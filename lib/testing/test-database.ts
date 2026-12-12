/**
 * Integration-test harness for the TEST database (Neon branch `devos-test`,
 * M5 decision 3). Not a test file itself; `*.integration.test.ts` files use it.
 *
 * Safety:
 *  - Uses ONLY `TEST_DATABASE_URL`. If it is missing, the integration suites
 *    are skipped (unit tests still run).
 *  - Refuses (throws, failing the run) if it equals the real DATABASE_URL /
 *    DIRECT_URL, or points at the same Neon endpoint host as either of them.
 *  - Test users get emails `<scope>-…@devos-integration.test`; cleanup deletes
 *    only that scope's users (their rows cascade), so test files running in
 *    parallel never delete each other's users. Nothing else is touched.
 */
import type { PrismaClient } from "@/lib/generated/prisma/client";

export const TEST_EMAIL_DOMAIN = "devos-integration.test";

function endpointHost(url: string): string {
  // Pooled and direct URLs of the same Neon endpoint differ only by "-pooler".
  return new URL(url).hostname.replace("-pooler", "");
}

/** The test database URL, null if not configured. Throws if it could be the real database. */
export function resolveTestDatabaseUrl(): string | null {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI may provide real environment variables instead.
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return null;
  const real = [process.env.DATABASE_URL, process.env.DIRECT_URL].filter((u): u is string => Boolean(u));
  if (real.includes(url) || real.some((r) => endpointHost(r) === endpointHost(url))) {
    throw new Error("TEST_DATABASE_URL points at the real database. Refusing to run integration tests.");
  }
  return url;
}

/**
 * Point the app's `getDb()` at the test database for this test file and
 * return a function that restores the previous value.
 */
export function useTestDatabase(url: string): () => void {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  return () => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  };
}

/** Create a throwaway user on the test database. `scope` = one per test file. */
export async function createTestUser(db: PrismaClient, scope: string, label: string): Promise<string> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const user = await db.user.create({
    data: { name: `Integration ${scope} ${label}`, email: `${scope}-${label}-${suffix}@${TEST_EMAIL_DOMAIN}`, emailVerified: true },
    select: { id: true },
  });
  return user.id;
}

/**
 * Reset DevOS's own rate-limit counters (keys "app:<rule>:<userId>") for these
 * test users, so suites that send many requests test their feature, not the
 * burst limit. Only the given users' keys are touched.
 */
export async function clearRateLimits(db: PrismaClient, userIds: string[]): Promise<void> {
  await db.rateLimit.deleteMany({ where: { OR: userIds.map((id) => ({ key: { startsWith: "app:", endsWith: `:${id}` } })) } });
}

/** Delete this scope's integration-test users (and, by cascade, their rows). */
export async function deleteTestUsers(db: PrismaClient, scope: string): Promise<number> {
  if (!/^[a-z0-9]+$/.test(scope)) throw new Error("Test scope must be lowercase letters/digits.");
  const { count } = await db.user.deleteMany({
    where: { AND: [{ email: { startsWith: `${scope}-` } }, { email: { endsWith: `@${TEST_EMAIL_DOMAIN}` } }] },
  });
  return count;
}
