/**
 * Integration tests: the REAL preferences Server Action and query against the
 * TEST database (Neon branch devos-test). Skipped without TEST_DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { getPreferences } from "@/lib/server/preferences";
import { DEFAULT_PREFERENCES } from "@/lib/settings/preferences";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { savePreferencesAction } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => session.userId,
  getCurrentUser: async () => null,
}));

// Each test makes several round-trips to a remote database; 5 s (the default) is too tight.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "settings";

const valid = { timeZone: "Asia/Kolkata", targetCodingHours: 12.5, targetDsaProblems: 20, targetTasksShipped: 5, targetLearningSessions: 4 };

describe.skipIf(!testUrl)("preferences (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  const row = (userId: string) => getDb().userSettings.findUnique({ where: { userId } });

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(getDb(), SCOPE);
    alice = await createTestUser(getDb(), SCOPE, "alice");
    bob = await createTestUser(getDb(), SCOPE, "bob");
  });

  afterAll(async () => {
    await deleteTestUsers(getDb(), SCOPE);
    await getDb().$disconnect();
    restoreEnv();
  });

  it("uses defaults when the user has never saved", async () => {
    expect(await getPreferences(alice)).toEqual(DEFAULT_PREFERENCES);
    expect(await row(alice)).toBeNull();
  });

  it("creates, then updates, the session user's row only", async () => {
    session.userId = alice;
    expect(await savePreferencesAction(valid)).toEqual({ ok: true });
    expect(await row(alice)).toMatchObject({ timeZone: "Asia/Kolkata", targetCodingMinutes: 750, targetDsaProblems: 20 });

    expect(await savePreferencesAction({ ...valid, timeZone: "Europe/London", targetCodingHours: 20 })).toEqual({ ok: true });
    expect(await row(alice)).toMatchObject({ timeZone: "Europe/London", targetCodingMinutes: 1200 });
    expect(await getDb().userSettings.count({ where: { userId: alice } })).toBe(1);
    expect(await row(bob)).toBeNull();
  });

  it("ignores a userId smuggled into the payload", async () => {
    session.userId = alice;
    await savePreferencesAction({ ...valid, userId: bob });
    expect(await row(bob)).toBeNull();
  });

  it.each([
    [{ ...valid, timeZone: "Mars/Olympus" }, "timeZone"],
    [{ ...valid, targetCodingHours: 169 }, "targetCodingHours"],
    [{ ...valid, targetDsaProblems: "20" }, "targetDsaProblems"],
    [{ ...valid, targetLearningSessions: 8 }, "targetLearningSessions"],
    [{ ...valid, targetTasksShipped: -1 }, "targetTasksShipped"],
  ])("rejects invalid input without changing the stored row (%j)", async (input, field) => {
    session.userId = alice;
    const before = await row(alice);
    const result = await savePreferencesAction(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors ?? {})).toContain(field);
    expect(await row(alice)).toEqual(before);
  });

  it("the database CHECK constraints back up validation", async () => {
    await expect(getDb().userSettings.update({ where: { userId: alice }, data: { targetLearningSessions: 9 } })).rejects.toThrow();
    await expect(getDb().userSettings.update({ where: { userId: alice }, data: { timeZone: "" } })).rejects.toThrow();
  });
});
