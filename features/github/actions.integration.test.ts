/** GitHub sync against the TEST database. GitHub's HTTP API and the stored token are faked. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/v1/github/route";
import { GET as recent } from "@/app/api/v1/github/recent/route";
import { githubSnapshot } from "@/shared/github";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { forgetGitHubDataAction, linkRepositoryAction, syncGitHubAction } from "./actions";
import { getGitHubData, getRepositoryOptions } from "./data/queries";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({ resolveSessionUser: async () => session.userId ? { id: session.userId } : null, getCurrentUserId: async () => session.userId, getCurrentUser: async () => null }));
vi.mock("@/lib/server/auth", () => ({ isGitHubEnabled: () => true, getAuth: () => ({ api: { getAccessToken: async () => ({ accessToken: "fake-token" }) } }) }));
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "github";
const refused = { ok: false };

const month = { totalCommitContributions: 7, totalPullRequestContributions: 2, totalIssueContributions: 0, totalPullRequestReviewContributions: 1 };
const repo = (id: string, stars = 0) => ({
  id, name: `repo-${id}`, nameWithOwner: `octo/repo-${id}`, url: `https://github.com/octo/repo-${id}`, description: null, stargazerCount: stars,
  isFork: false, isArchived: false, pushedAt: "2026-12-01T00:00:00Z", primaryLanguage: { name: "TypeScript" }, languages: { edges: [{ size: 100, node: { name: "TypeScript" } }] },
});
let github: { databaseId: number; days: { date: string; contributionCount: number }[]; repos: ReturnType<typeof repo>[]; status: number; errors?: object[] };

describe.skipIf(!testUrl)("GitHub sync (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  const as = (id: string) => (session.userId = id);
  const clearCooldown = () => getDb().gitHubAccount.updateMany({ where: { userId: alice }, data: { lastSyncedAt: new Date(0) } });

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(getDb(), SCOPE);
    alice = await createTestUser(getDb(), SCOPE, "alice");
    bob = await createTestUser(getDb(), SCOPE, "bob");
    const accountId = String(Date.now());
    await getDb().account.create({ data: { userId: alice, providerId: "github", accountId } });
    github = { databaseId: Number(accountId), days: [], repos: [], status: 200 };
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      expect(url).toBe("https://api.github.com/graphql");
      const { query } = JSON.parse(String(init.body)) as { query: string };
      expect(query.trim()).toMatch(/^query/); // never a mutation
      const viewer = query.includes("repositories(")
        ? { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: github.repos } }
        : {
            databaseId: github.databaseId,
            login: "octo",
            contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: github.days }] } },
            ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`m${i}`, month])),
          };
      return new Response(JSON.stringify({ data: { viewer }, errors: github.errors }), { status: github.status });
    });
  });
  beforeEach(() => {
    as(alice);
    Object.assign(github, { status: 200, errors: undefined, days: [{ date: "2026-12-10", contributionCount: 3 }], repos: [repo("1"), repo("2")] });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await deleteTestUsers(getDb(), SCOPE);
    await getDb().$disconnect();
    restoreEnv();
  });

  it("refuses without a linked account", async () => {
    as(bob);
    expect(await syncGitHubAction()).toMatchObject({ ok: false, message: expect.stringContaining("Connect GitHub") });
  });

  it("syncs, enforces the cooldown, and re-syncs idempotently while keeping older days", async () => {
    expect(await syncGitHubAction()).toEqual({ ok: true });
    expect(await syncGitHubAction()).toMatchObject({ ok: false, message: expect.stringContaining("less than a minute") });
    const id = String(github.databaseId);
    const first = (await getGitHubData(alice, id))!;
    expect(first).toMatchObject({ login: "octo", days: [{ date: "2026-12-10", count: 3 }] });
    expect(first.months).toHaveLength(12);
    expect(first.repositories.map((r) => r.name).sort()).toEqual(["repo-1", "repo-2"]);

    await clearCooldown();
    Object.assign(github, { days: [{ date: "2026-12-11", contributionCount: 1 }], repos: [repo("1", 9)] });
    expect(await syncGitHubAction()).toEqual({ ok: true });
    const second = (await getGitHubData(alice, id))!;
    expect(second.days).toEqual([{ date: "2026-12-10", count: 3 }, { date: "2026-12-11", count: 1 }]);
    expect(second.repositories).toMatchObject([{ id: first.repositories.find((r) => r.name === "repo-1")!.id, stars: 9 }]);
    expect(await getDb().activityLog.count({ where: { userId: alice } })).toBe(0); // never coding time
  });

  it("a failed sync changes nothing and explains itself", async () => {
    const before = await getGitHubData(alice, String(github.databaseId));
    for (const [change, message] of [
      [{ status: 401 }, "reconnect"],
      [{ status: 429 }, "rate limit"],
      [{ status: 500 }, "isn't responding"],
      [{ status: 200, errors: [{ type: "SOMETHING" }] }, "returned an error"],
      [{ errors: undefined, databaseId: github.databaseId + 1 }, "different account"],
    ] as const) {
      await clearCooldown();
      const id = github.databaseId;
      Object.assign(github, change);
      expect(await syncGitHubAction()).toMatchObject({ ok: false, message: expect.stringContaining(message) });
      github.databaseId = id;
    }
    const after = await getGitHubData(alice, String(github.databaseId));
    expect({ ...after, lastSyncedAt: null }).toEqual({ ...before, lastSyncedAt: null });
  });

  it("serves the same synced repositories to web and mobile, scoped to the current account", async () => {
    const request = (op?: string) => new Request("http://localhost:3000/api/v1/github", {
      method: op ? "POST" : "GET", headers: { "x-devos-client": "native", "content-type": "application/json" },
      body: op ? JSON.stringify({ op }) : undefined,
    });
    const read = async () => githubSnapshot.parse(await (await GET(request())).json());
    as("");
    expect((await GET(request())).status).toBe(401);
    expect((await POST(request("sync"))).status).toBe(401);
    expect((await recent(request())).status).toBe(401);
    as(bob);
    expect((await read()).data).toBeNull();
    expect((await POST(request("sync"))).status).toBe(409);
    expect((await recent(request())).status).toBe(409);
    as(alice);
    await clearCooldown();
    expect((await POST(request("sync"))).status).toBe(200);
    const web = await getGitHubData(alice, String(github.databaseId));
    const api = await read();
    expect(api.data?.repositories.map(r => r.id)).toEqual(web?.repositories.map(r => r.id));
    expect(api.data?.months.at(-1)?.commits).toBe(7);
    expect(JSON.stringify(api)).not.toContain("fake-token");
    expect((await POST(request("sync"))).status).toBe(429);
    expect((await POST(request("forget"))).ok).toBe(false);
    expect((await POST(new Request(request("sync"), { headers: { origin: "https://untrusted.example" } }))).status).toBe(403);
    const foreign = new Request("http://localhost:3000/?repositoryId=other");
    expect((await recent(foreign)).status).toBe(404);
    await clearCooldown();
    github.status = 401;
    expect((await POST(request("sync"))).status).toBe(403);
    expect((await recent(request())).status).toBe(403);
    expect((await read()).data?.repositories).toEqual(api.data?.repositories);
    github.status = 200;
    await clearCooldown();
    github.repos = [repo("1", 27)];
    expect(await syncGitHubAction()).toEqual({ ok: true });
    expect((await read()).data?.stars).toBe(27);
    as(bob);
    expect((await read()).data).toBeNull();
  });

  it("projects only link the user's own repositories", async () => {
    const [{ id: repositoryId }] = await getRepositoryOptions(alice);
    const project = async (userId: string) => (await getDb().project.create({ data: { userId, name: "P", stack: [] } })).id;
    const [mine, theirs] = [await project(alice), await project(bob)];
    expect(await linkRepositoryAction(mine, repositoryId)).toEqual({ ok: true });
    expect(await linkRepositoryAction(theirs, repositoryId)).toMatchObject(refused);
    as(bob);
    expect(await linkRepositoryAction(theirs, repositoryId)).toMatchObject(refused);
    expect(await linkRepositoryAction(mine, null)).toMatchObject(refused);
    expect((await getDb().project.findUniqueOrThrow({ where: { id: mine } })).repositoryId).toBe(repositoryId);
  });

  it("disconnecting deletes synced data but never projects", async () => {
    expect(await forgetGitHubDataAction()).toMatchObject(refused); // still linked
    await getDb().account.deleteMany({ where: { userId: alice, providerId: "github" } });
    expect(await forgetGitHubDataAction()).toEqual({ ok: true });
    expect(await getDb().gitHubAccount.count({ where: { userId: alice } })).toBe(0);
    expect(await getDb().project.findMany({ where: { userId: alice }, select: { repositoryId: true } })).toEqual([{ repositoryId: null }]);
  });
});
