/**
 * Shared rate limits (M10) against the TEST database: DevOS's own limiter and
 * Better Auth's database-backed limits on /api/auth/*. Only rows whose keys
 * belong to this run are created and deleted.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { RATE_RULES, rateKey } from "@/lib/security/rate-limit-rules";
import { resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { consumeRateLimit } from "./rate-limit";

vi.mock("server-only", () => ({}));
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const run = `ratelimit-${crypto.randomUUID().slice(0, 8)}`;
// A documentation-range IP (RFC 5737) unique to this run, so parallel runs never share a bucket.
const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}`;

describe.skipIf(!testUrl)("shared rate limits (integration, test database)", () => {
  let restoreEnv: () => void;

  beforeAll(() => {
    restoreEnv = useTestDatabase(testUrl!);
  });
  afterAll(async () => {
    await getDb().rateLimit.deleteMany({ where: { OR: [{ key: { contains: run } }, { key: { contains: ip } }] } });
    await getDb().$disconnect();
    restoreEnv();
  });

  it("allows exactly `max` requests per window, then refuses with a retry time", async () => {
    const { max, windowSeconds } = RATE_RULES.mentor;
    const now = Date.now();
    for (let i = 0; i < max; i++) expect((await consumeRateLimit("mentor", `${run}-seq`, now + i)).allowed).toBe(true);
    const refused = await consumeRateLimit("mentor", `${run}-seq`, now + max);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBeGreaterThan(0);
    expect(refused.retryAfter).toBeLessThanOrEqual(windowSeconds);
    // Refused requests aren't counted and don't move the window.
    const row = await getDb().rateLimit.findUnique({ where: { key: rateKey("mentor", `${run}-seq`) } });
    expect(row).toMatchObject({ count: max, lastRequest: BigInt(now) });
    // A new window starts fresh.
    expect((await consumeRateLimit("mentor", `${run}-seq`, now + windowSeconds * 1000 + 1)).allowed).toBe(true);
  });

  it("holds under concurrency: parallel requests can't exceed the limit", async () => {
    const { max } = RATE_RULES.mentor;
    const results = await Promise.all(Array.from({ length: max * 3 }, () => consumeRateLimit("mentor", `${run}-par`)));
    expect(results.filter((r) => r.allowed)).toHaveLength(max);
  });

  it("keeps rules and subjects apart", async () => {
    const { max } = RATE_RULES.githubSync;
    for (let i = 0; i < max; i++) await consumeRateLimit("githubSync", `${run}-a`);
    expect((await consumeRateLimit("githubSync", `${run}-a`)).allowed).toBe(false);
    expect((await consumeRateLimit("githubSync", `${run}-b`)).allowed).toBe(true);
    expect((await consumeRateLimit("browserImport", `${run}-a`)).allowed).toBe(true);
  });

  it("Better Auth stores its sign-in limit in Postgres and returns 429", async () => {
    vi.resetModules();
    const { getAuth } = await import("./auth");
    const handler = getAuth().handler;
    const baseUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    const signIn = () =>
      handler(
        new Request(`${baseUrl}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: baseUrl, "x-forwarded-for": ip },
          body: JSON.stringify({ email: `${run}@devos-integration.test`, password: "wrong-password-123" }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await signIn()).status);
    expect(statuses.slice(0, 5).every((s) => s === 401 || s === 400)).toBe(true); // unknown user, not rate limited yet
    expect(statuses.slice(5)).toEqual([429, 429]);
    const rows = await getDb().rateLimit.findMany({ where: { key: { contains: ip } }, select: { count: true } });
    expect(rows.length).toBeGreaterThan(0);
  });
});
