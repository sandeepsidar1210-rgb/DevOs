/**
 * Integration tests: the REAL coding-time Server Actions and queries against
 * the TEST database (Neon branch devos-test). Only the session lookup and
 * Next's `refresh()` are replaced, so each test decides who is "signed in".
 * Skipped when TEST_DATABASE_URL isn't set; refuses to run against the real DB.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, fromDateKey, todayKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { getPreferences } from "@/lib/server/preferences";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { getDashboardData } from "@/features/dashboard/data/get-dashboard-data";
import { getActivityEntries, getProjectOptions } from "./data/queries";
import { ACTIVITY_LIMITS } from "./lib/activity";
import { deleteActivityAction, logActivityAction, updateActivityAction } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => session.userId,
  getCurrentUser: async () => null,
}));

// Each test makes several round-trips to a remote database; concurrency tests retry.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "activity";

describe.skipIf(!testUrl)("coding-time actions (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  let aliceProject: string;
  let aliceProject2: string;
  let bobProject: string;
  // Alice works in India: "today" (and "future") follow Asia/Kolkata for her.
  const zone = "Asia/Kolkata";
  const today = todayKey(zone);
  const yesterday = addDays(today, -1);

  const db = () => getDb();
  const as = (userId: string) => (session.userId = userId);
  const entry = (extra: Record<string, unknown> = {}) => ({ date: today, category: "projects", minutes: 60, note: "", projectId: null, ...extra });
  const rowsOf = (userId: string) =>
    db().activityLog.findMany({ where: { userId }, orderBy: [{ date: "asc" }, { createdAt: "asc" }], select: { id: true, date: true, category: true, minutes: true, note: true, projectId: true, source: true } });
  const dayTotal = async (userId: string, date: string) => {
    const { _count, _sum } = await db().activityLog.aggregate({ where: { userId, date: fromDateKey(date) }, _count: true, _sum: { minutes: true } });
    return { entries: _count, minutes: _sum.minutes ?? 0 };
  };
  /** Fill a day directly (bypassing the actions) to set up cap tests quickly. */
  const seed = (userId: string, date: string, minutesEach: number[], source: "MANUAL" | "GITHUB" = "MANUAL") =>
    db().activityLog.createMany({ data: minutesEach.map((minutes) => ({ userId, date: fromDateKey(date), category: "DSA" as const, minutes, source })) });
  const onlyId = async (userId: string) => (await db().activityLog.findFirstOrThrow({ where: { userId }, select: { id: true } })).id;

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(db(), SCOPE); // leftovers from an interrupted run
    alice = await createTestUser(db(), SCOPE, "alice");
    bob = await createTestUser(db(), SCOPE, "bob");
    // Same zone for both, so "today" is the same day for each of them.
    await db().userSettings.createMany({ data: [{ userId: alice, timeZone: zone }, { userId: bob, timeZone: zone }] });
    aliceProject = (await db().project.create({ data: { userId: alice, name: "Alice API", stack: [] } })).id;
    aliceProject2 = (await db().project.create({ data: { userId: alice, name: "Alice CLI", stack: [] } })).id;
    bobProject = (await db().project.create({ data: { userId: bob, name: "Bob Secret", stack: [] } })).id;
  });

  afterAll(async () => {
    await deleteTestUsers(db(), SCOPE); // cascades to their projects and activity
    await db().$disconnect();
    restoreEnv();
  });

  beforeEach(async () => {
    await db().activityLog.deleteMany({ where: { userId: { in: [alice, bob] } } });
    as(alice);
  });

  // ─── Normal use ───────────────────────────────────────────────────────────

  it("logs entries with and without a note / project; blank note → null", async () => {
    expect(await logActivityAction(entry({ minutes: 90, note: "  Auth flow  ", projectId: aliceProject }))).toEqual({ ok: true });
    expect(await logActivityAction(entry({ category: "learning", minutes: 30, note: "   " }))).toEqual({ ok: true });
    expect(await logActivityAction({ date: today, category: "dsa", minutes: 45 })).toEqual({ ok: true }); // note/project omitted

    expect(await rowsOf(alice)).toMatchObject([
      { category: "PROJECTS", minutes: 90, note: "Auth flow", projectId: aliceProject, source: "MANUAL" },
      { category: "LEARNING", minutes: 30, note: null, projectId: null, source: "MANUAL" },
      { category: "DSA", minutes: 45, note: null, projectId: null, source: "MANUAL" },
    ]);
    expect(await dayTotal(alice, today)).toEqual({ entries: 3, minutes: 165 });
  });

  it("keeps several entries on one day and on different days apart", async () => {
    await logActivityAction(entry({ minutes: 20 }));
    await logActivityAction(entry({ minutes: 20 }));
    await logActivityAction(entry({ minutes: 20, date: yesterday }));
    await logActivityAction(entry({ minutes: 20, date: "2020-02-29" })); // far in the past is fine
    expect(await dayTotal(alice, today)).toEqual({ entries: 2, minutes: 40 });
    expect(await dayTotal(alice, yesterday)).toEqual({ entries: 1, minutes: 20 });
    expect(await dayTotal(alice, "2020-02-29")).toEqual({ entries: 1, minutes: 20 });
  });

  it("edits every field, including moving the entry to another day and unlinking", async () => {
    await logActivityAction(entry({ minutes: 60, note: "draft", projectId: aliceProject }));
    const id = await onlyId(alice);

    expect(await updateActivityAction(id, entry({ date: yesterday, category: "learning", minutes: 75, note: "Read RFC", projectId: aliceProject2 }))).toEqual({ ok: true });
    expect(await rowsOf(alice)).toMatchObject([{ id, date: fromDateKey(yesterday), category: "LEARNING", minutes: 75, note: "Read RFC", projectId: aliceProject2, source: "MANUAL" }]);

    expect(await updateActivityAction(id, entry({ date: yesterday, minutes: 75 }))).toEqual({ ok: true }); // no note, no project
    expect(await rowsOf(alice)).toMatchObject([{ id, note: null, projectId: null }]);
  });

  it("deletes an entry", async () => {
    await logActivityAction(entry());
    const id = await onlyId(alice);
    expect(await deleteActivityAction(id)).toEqual({ ok: true });
    expect(await rowsOf(alice)).toHaveLength(0);
    expect(await deleteActivityAction(id)).toMatchObject({ ok: false }); // already gone
  });

  it("deleting a linked project keeps the time and clears the link", async () => {
    const temp = (await db().project.create({ data: { userId: alice, name: "Short-lived", stack: [] } })).id;
    await logActivityAction(entry({ minutes: 50, projectId: temp }));
    await db().project.delete({ where: { id: temp } });
    expect(await rowsOf(alice)).toMatchObject([{ minutes: 50, projectId: null }]);
  });

  it("queries return only the user's own entries and projects", async () => {
    await logActivityAction(entry({ minutes: 30, projectId: aliceProject, note: "mine" }));
    as(bob);
    await logActivityAction(entry({ minutes: 40, projectId: bobProject }));
    await seed(alice, yesterday, [25], "GITHUB");

    const aliceEntries = await getActivityEntries(alice, addDays(today, -13), today);
    expect(aliceEntries).toMatchObject([
      { date: today, category: "projects", minutes: 30, note: "mine", project: { id: aliceProject, name: "Alice API" }, editable: true },
      { date: yesterday, category: "dsa", minutes: 25, project: null, editable: false },
    ]);
    expect(JSON.stringify(aliceEntries)).not.toContain("Bob Secret");
    expect((await getProjectOptions(alice)).map((p) => p.name)).toEqual(["Alice API", "Alice CLI"]);
    expect((await getProjectOptions(bob)).map((p) => p.name)).toEqual(["Bob Secret"]);
    // The window bounds are inclusive and exclusive of everything else.
    await seed(alice, addDays(today, -14), [10]);
    expect(await getActivityEntries(alice, addDays(today, -13), today)).toHaveLength(2);
  });

  it("the dashboard's numbers come from the logged entries", async () => {
    const prefs = await getPreferences(alice);
    expect(prefs.timeZone).toBe(zone);
    const before = await getDashboardData(alice, prefs, today);
    expect(before.activity.at(-1)).toEqual({ date: today, projects: 0, dsa: 0, learning: 0 });
    expect(before.stats.find((s) => s.id === "streak")?.value).toBe("0 days");

    await logActivityAction(entry({ minutes: 90 }));
    await logActivityAction(entry({ category: "learning", minutes: 30 }));
    await logActivityAction(entry({ category: "dsa", minutes: 45, date: yesterday }));

    const after = await getDashboardData(alice, prefs, today);
    expect(after.activity.at(-1)).toEqual({ date: today, projects: 90, dsa: 0, learning: 30 });
    expect(after.activity.at(-2)).toEqual({ date: yesterday, projects: 0, dsa: 45, learning: 0 });
    expect(after.stats.find((s) => s.id === "codingTime")?.value).toBe("2.8h"); // 165 min
    expect(after.stats.find((s) => s.id === "streak")?.value).toBe("2 days");
    expect(after.weeklyTargets.find((t) => t.id === "coding")?.current).toBe(2.8);
    expect(after.weeklyTargets.find((t) => t.id === "learning")?.current).toBe(1);

    // Bob's dashboard is untouched by Alice's time.
    const bobData = await getDashboardData(bob, await getPreferences(bob));
    expect(bobData.activity.every((d) => d.projects + d.dsa + d.learning === 0)).toBe(true);
  });

  // ─── Validation (nothing written) ─────────────────────────────────────────

  it("refuses invalid input field by field and writes nothing", async () => {
    for (const minutes of [0, 1441, 1.5, "60", null]) {
      expect(await logActivityAction(entry({ minutes })), String(minutes)).toMatchObject({ ok: false, fieldErrors: { minutes: expect.any(String) } });
    }
    expect(await logActivityAction(entry({ category: "chores" }))).toMatchObject({ ok: false, fieldErrors: { category: expect.any(String) } });
    expect(await logActivityAction(entry({ category: "PROJECTS" }))).toMatchObject({ ok: false, fieldErrors: { category: expect.any(String) } });
    expect(await logActivityAction(entry({ date: "2026-02-30" }))).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    expect(await logActivityAction(entry({ note: "x".repeat(ACTIVITY_LIMITS.noteMax + 1) }))).toMatchObject({ ok: false, fieldErrors: { note: expect.any(String) } });
    expect(await logActivityAction(entry({ projectId: 42 }))).toMatchObject({ ok: false, fieldErrors: { projectId: expect.any(String) } });
    for (const garbage of [null, undefined, "60 minutes", 60, [], [entry()]]) {
      expect(await logActivityAction(garbage), JSON.stringify(garbage) ?? "undefined").toMatchObject({ ok: false });
    }
    expect(await rowsOf(alice)).toHaveLength(0);
  });

  it("refuses future dates in the user's time zone, and dates before 2000", async () => {
    expect(await logActivityAction(entry({ date: addDays(today, 1) }))).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    expect(await logActivityAction(entry({ date: "1999-12-31" }))).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    await logActivityAction(entry());
    const id = await onlyId(alice);
    expect(await updateActivityAction(id, entry({ date: addDays(today, 1) }))).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    expect(await rowsOf(alice)).toMatchObject([{ id, date: fromDateKey(today) }]);
  });

  it("ignores a smuggled userId / source / id: entries are the session user's and MANUAL", async () => {
    expect(await logActivityAction({ ...entry(), userId: bob, source: "GITHUB", id: "chosen-id" })).toEqual({ ok: true });
    const rows = await rowsOf(alice);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "MANUAL" });
    expect(rows[0].id).not.toBe("chosen-id");
    expect(await rowsOf(bob)).toHaveLength(0);
  });

  it("refuses malformed ids without touching anything", async () => {
    await logActivityAction(entry());
    for (const id of [null, 42, {}, "x".repeat(65)]) {
      expect(await updateActivityAction(id, entry({ minutes: 5 }))).toMatchObject({ ok: false });
      expect(await deleteActivityAction(id)).toMatchObject({ ok: false });
    }
    expect(await rowsOf(alice)).toMatchObject([{ minutes: 60 }]);
  });

  // ─── Authorization ────────────────────────────────────────────────────────

  it("refuses linking another user's project, or one that doesn't exist (log and edit)", async () => {
    expect(await logActivityAction(entry({ projectId: bobProject }))).toMatchObject({ ok: false, fieldErrors: { projectId: expect.any(String) } });
    expect(await logActivityAction(entry({ projectId: "c00000000000000000nonexist" }))).toMatchObject({ ok: false, fieldErrors: { projectId: expect.any(String) } });
    expect(await rowsOf(alice)).toHaveLength(0);

    await logActivityAction(entry({ projectId: aliceProject }));
    const id = await onlyId(alice);
    expect(await updateActivityAction(id, entry({ projectId: bobProject }))).toMatchObject({ ok: false, fieldErrors: { projectId: expect.any(String) } });
    expect(await rowsOf(alice)).toMatchObject([{ id, projectId: aliceProject }]);
  });

  it("another user can't edit or delete your entry (it's simply not found)", async () => {
    await logActivityAction(entry({ minutes: 60, note: "alice's", projectId: aliceProject }));
    const id = await onlyId(alice);
    as(bob);
    expect(await updateActivityAction(id, entry({ minutes: 1, note: "hacked" }))).toMatchObject({ ok: false, message: expect.stringContaining("no longer exists") });
    expect(await updateActivityAction(id, entry({ minutes: 1, projectId: bobProject }))).toMatchObject({ ok: false });
    expect(await deleteActivityAction(id)).toMatchObject({ ok: false, message: expect.stringContaining("no longer exists") });
    expect(await rowsOf(alice)).toMatchObject([{ id, minutes: 60, note: "alice's", projectId: aliceProject }]);
    expect(await rowsOf(bob)).toHaveLength(0);
  });

  it("GitHub-synced entries are read-only: no edit, no delete", async () => {
    await seed(alice, today, [40], "GITHUB");
    const id = await onlyId(alice);
    expect(await updateActivityAction(id, entry({ minutes: 1 }))).toMatchObject({ ok: false, message: expect.stringContaining("GitHub") });
    expect(await deleteActivityAction(id)).toMatchObject({ ok: false, message: expect.stringContaining("GitHub") });
    expect(await rowsOf(alice)).toMatchObject([{ id, minutes: 40, source: "GITHUB" }]);
    // …and another user still just gets "not found" for it.
    as(bob);
    expect(await deleteActivityAction(id)).toMatchObject({ ok: false, message: expect.stringContaining("no longer exists") });
  });

  // ─── Daily caps ───────────────────────────────────────────────────────────

  it("entries cap: the 50th entry is accepted, the 51st refused", async () => {
    await seed(alice, today, Array(ACTIVITY_LIMITS.entriesPerDay - 1).fill(1));
    expect(await logActivityAction(entry({ minutes: 1 }))).toEqual({ ok: true });
    expect(await logActivityAction(entry({ minutes: 1 }))).toMatchObject({ ok: false, message: expect.stringContaining("50 entries") });
    expect(await dayTotal(alice, today)).toEqual({ entries: 50, minutes: 50 });
    // The cap is per day: yesterday still has room.
    expect(await logActivityAction(entry({ minutes: 1, date: yesterday }))).toEqual({ ok: true });
  });

  it("minutes cap: exactly 1,440 in total is accepted, one more minute refused", async () => {
    await seed(alice, today, [600, 600]);
    expect(await logActivityAction(entry({ minutes: 241 }))).toMatchObject({ ok: false, fieldErrors: { minutes: expect.stringContaining("at most 4h more") } });
    expect(await logActivityAction(entry({ minutes: 240 }))).toEqual({ ok: true });
    expect(await logActivityAction(entry({ minutes: 1 }))).toMatchObject({ ok: false, fieldErrors: { minutes: expect.stringContaining("no more time fits") } });
    expect(await dayTotal(alice, today)).toEqual({ entries: 3, minutes: 1440 });
  });

  it("GitHub time counts toward the day's caps too", async () => {
    await seed(alice, today, [1400], "GITHUB");
    expect(await logActivityAction(entry({ minutes: 41 }))).toMatchObject({ ok: false });
    expect(await logActivityAction(entry({ minutes: 40 }))).toEqual({ ok: true });
  });

  it("edits: growing past the cap is refused, shrinking or staying at the cap is fine", async () => {
    await seed(alice, today, [1200]);
    await logActivityAction(entry({ minutes: 120 })); // day: 1320
    const id = (await rowsOf(alice)).find((r) => r.minutes === 120)!.id;
    expect(await updateActivityAction(id, entry({ minutes: 240 }))).toEqual({ ok: true }); // exactly 1440, not double-counted
    expect(await updateActivityAction(id, entry({ minutes: 241 }))).toMatchObject({ ok: false, fieldErrors: { minutes: expect.any(String) } });
    expect(await updateActivityAction(id, entry({ minutes: 10 }))).toEqual({ ok: true });
    expect(await dayTotal(alice, today)).toEqual({ entries: 2, minutes: 1210 });
  });

  it("editing an entry on a full day (50 entries) is allowed; moving one onto a full day is not", async () => {
    await seed(alice, today, Array(ACTIVITY_LIMITS.entriesPerDay - 1).fill(1));
    await logActivityAction(entry({ minutes: 1, note: "the 50th" }));
    const fiftieth = (await rowsOf(alice)).find((r) => r.note === "the 50th")!.id;
    expect(await updateActivityAction(fiftieth, entry({ minutes: 5, note: "edited" }))).toEqual({ ok: true });

    await logActivityAction(entry({ date: yesterday, minutes: 30, note: "mover" }));
    const mover = (await rowsOf(alice)).find((r) => r.note === "mover")!.id;
    expect(await updateActivityAction(mover, entry({ date: today, minutes: 30 }))).toMatchObject({ ok: false, message: expect.stringContaining("50 entries") });
    expect(await dayTotal(alice, yesterday)).toEqual({ entries: 1, minutes: 30 });

    await seed(alice, addDays(today, -2), [1430]);
    expect(await updateActivityAction(mover, entry({ date: addDays(today, -2), minutes: 30 }))).toMatchObject({ ok: false, fieldErrors: { minutes: expect.any(String) } });
    expect(await updateActivityAction(mover, entry({ date: addDays(today, -2), minutes: 10 }))).toEqual({ ok: true });
  });

  it("caps are per user: Alice's full day doesn't affect Bob", async () => {
    await seed(alice, today, [1440]);
    await seed(alice, yesterday, Array(ACTIVITY_LIMITS.entriesPerDay).fill(1));
    as(bob);
    expect(await logActivityAction(entry({ minutes: 1440 }))).toEqual({ ok: true });
    expect(await logActivityAction(entry({ minutes: 1, date: yesterday }))).toEqual({ ok: true });
  });

  // ─── Concurrency ──────────────────────────────────────────────────────────

  it("10 simultaneous 200-minute logs on one day never exceed 1,440 minutes", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => logActivityAction(entry({ minutes: 200 }))));
    const succeeded = results.filter((r) => r.ok).length;
    const total = await dayTotal(alice, today);
    expect(total.minutes).toBe(succeeded * 200);
    expect(total.minutes).toBeLessThanOrEqual(ACTIVITY_LIMITS.minutesPerDay);
    // Every refusal is the cap or a lost race reported to the user, never an unexpected error.
    for (const r of results.filter((x) => !x.ok)) {
      expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/more fits|no more time fits|same moment/) });
    }
    // Retrying the refused ones one by one fills the day to exactly 7 × 200 = 1,400, then refuses.
    while ((await logActivityAction(entry({ minutes: 200 }))).ok);
    expect(await dayTotal(alice, today)).toEqual({ entries: 7, minutes: 1400 });
  });

  it("simultaneous logs near the 50-entry cap never exceed 50", async () => {
    await seed(alice, today, Array(ACTIVITY_LIMITS.entriesPerDay - 3).fill(1));
    const results = await Promise.all(Array.from({ length: 8 }, () => logActivityAction(entry({ minutes: 1 }))));
    const { entries } = await dayTotal(alice, today);
    expect(entries).toBe(ACTIVITY_LIMITS.entriesPerDay - 3 + results.filter((r) => r.ok).length);
    expect(entries).toBeLessThanOrEqual(ACTIVITY_LIMITS.entriesPerDay);
    while ((await logActivityAction(entry({ minutes: 1 }))).ok);
    expect((await dayTotal(alice, today)).entries).toBe(ACTIVITY_LIMITS.entriesPerDay);
  });

  it("simultaneous edits growing two entries can't push the day past 1,440", async () => {
    await seed(alice, today, [1000]);
    await logActivityAction(entry({ minutes: 100, note: "a" }));
    await logActivityAction(entry({ minutes: 100, note: "b" }));
    const rows = await rowsOf(alice);
    const a = rows.find((r) => r.note === "a")!.id;
    const b = rows.find((r) => r.note === "b")!.id;
    // Each edit alone fits (1000 + 300 + 100 = 1400); both together would be 1600.
    const results = await Promise.all([updateActivityAction(a, entry({ minutes: 300, note: "a" })), updateActivityAction(b, entry({ minutes: 300, note: "b" }))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await dayTotal(alice, today)).minutes).toBe(1400);
  });
});
