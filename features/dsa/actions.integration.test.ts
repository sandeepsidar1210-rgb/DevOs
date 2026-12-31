/**
 * Integration tests: the REAL DSA Server Actions against the TEST database
 * (Neon branch devos-test). Only the session lookup and `refresh()` are
 * replaced. Skipped without TEST_DATABASE_URL; refuses the real database.
 * Catalog rows created here have `itest-` slugs and are removed afterwards.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, fromDateKey, todayKey } from "@/lib/dates";
import { transferDemoProblems, resetDemoProblems } from "@/prisma/demo-problems";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { getDsaCounts, getUserProblems } from "./data/queries";
import { solvedInLastDays, solvedProblems } from "./lib/problems";
import { DSA_LIMITS } from "./lib/validation";
import {
  addAttemptAction,
  deleteAttemptAction,
  deleteProblemAction,
  logProblemAction,
  setRevisitAction,
  updateAttemptAction,
  updateProblemAction,
} from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => session.userId,
  getCurrentUser: async () => null,
}));

// Each test makes several round-trips to a remote database; 5 s (the default) is too tight.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "dsa";
const RUN = crypto.randomUUID().slice(0, 6);

describe.skipIf(!testUrl)("DSA actions (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  const zone = "Asia/Kolkata";
  const today = todayKey(zone);
  const db = () => getDb();
  const as = (userId: string) => (session.userId = userId);
  /** A problem only this run uses; its catalog slug is itest-<run>-<name>. */
  const fresh = (name: string, extra: Record<string, unknown> = {}) => ({
    platform: "LeetCode",
    title: `ITest ${RUN} ${name}`,
    difficulty: "Medium",
    topics: ["Graphs"],
    url: "",
    date: today,
    timeMinutes: 25,
    outcome: "Solved",
    ...extra,
  });
  const problemsOf = (userId: string) => getUserProblems(userId);
  const catalogSnapshot = () => db().dsaProblem.findMany({ where: { NOT: { slug: { startsWith: "itest-" } } }, orderBy: { id: "asc" } });

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(db(), SCOPE);
    alice = await createTestUser(db(), SCOPE, "alice");
    bob = await createTestUser(db(), SCOPE, "bob");
    await db().userSettings.create({ data: { userId: alice, timeZone: zone } });
  });

  afterAll(async () => {
    await deleteTestUsers(db(), SCOPE);
    // Remove only this run's catalog rows, and only if nothing references them.
    await db().dsaProblem.deleteMany({ where: { slug: { startsWith: `itest-${RUN}` }, userProblems: { none: {} }, attempts: { none: {} } } });
    await db().$disconnect();
    restoreEnv();
  });

  beforeEach(async () => {
    await db().dsaUserProblem.deleteMany({ where: { userId: { in: [alice, bob] } } });
    as(alice);
  });

  it("demo adoption moves the parent and all attempts together", async () => {
    as(alice);
    for (let i = 0; i < 2; i++) expect((await logProblemAction(fresh("Demo"))).ok).toBe(true);
    const before = await problemsOf(alice);
    await db().$transaction([transferDemoProblems(db(), alice, bob)]);
    expect(await problemsOf(bob)).toEqual(before);
    expect(await problemsOf(alice)).toEqual([]);
  });

  it("repeated demo resets free the unique key without deleting another user's data", async () => {
    // Bob uses UTC. Between midnight and 05:30 in Kolkata, Alice's today
    // is still tomorrow for Bob. Use a date valid for both accounts.
    const input = fresh("Reset", { date: todayKey("UTC") });
    as(bob);
    expect((await logProblemAction(input)).ok).toBe(true);
    const untouched = await problemsOf(bob);
    as(alice);
    for (let i = 0; i < 2; i++) {
      expect((await logProblemAction(input)).ok).toBe(true);
      const { id, problemId, userId, title, difficulty, topics } = await db().dsaUserProblem.findFirstOrThrow({ where: { userId: alice } });
      await db().$transaction([resetDemoProblems(db(), alice)]);
      expect(await db().dsaAttempt.count({ where: { userProblemId: id } })).toBe(0);
      await db().dsaUserProblem.create({ data: { problemId, userId, title, difficulty, topics } });
      await resetDemoProblems(db(), alice);
    }
    expect(await problemsOf(bob)).toEqual(untouched);
  });

  it("logs a new problem: catalog identity + the user's own copy + one attempt", async () => {
    expect(await logProblemAction(fresh("Course Schedule", { topics: [" Graphs ", "graphs", "Topological Sort"] }))).toEqual({ ok: true });
    const [p] = await problemsOf(alice);
    expect(p).toMatchObject({
      title: `ITest ${RUN} Course Schedule`,
      slug: `itest-${RUN}-course-schedule`,
      difficulty: "Medium",
      topics: ["Graphs", "Topological Sort"],
      revisit: false,
      attempts: [{ date: today, timeMinutes: 25, outcome: "Solved" }],
    });
    expect(await db().dsaProblem.count({ where: { slug: `itest-${RUN}-course-schedule` } })).toBe(1);
  });

  it("logging the same problem again adds an attempt and keeps the details", async () => {
    await logProblemAction(fresh("Again", { difficulty: "Easy" }));
    await logProblemAction(fresh("Again", { difficulty: "Hard", topics: ["Other"], outcome: "Not solved", date: addDays(today, -1) }));
    const problems = await problemsOf(alice);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ difficulty: "Easy", topics: ["Graphs"] });
    expect(problems[0].attempts.map((a) => a.outcome)).toEqual(["Solved", "Not solved"]);
  });

  it("an existing catalog problem is reused and NEVER modified", async () => {
    const before = await catalogSnapshot();
    const existing = before[0];
    as(bob);
    expect(
      await logProblemAction({ platform: "LeetCode", title: "My own name for it", difficulty: "Hard", topics: ["Mine"], url: `https://leetcode.com/problems/${existing.slug}/`, date: todayKey("UTC"), timeMinutes: 9, outcome: "Solved with help" }),
    ).toEqual({ ok: true });
    expect(await catalogSnapshot()).toEqual(before);
    const [p] = await problemsOf(bob);
    expect(p).toMatchObject({ title: "My own name for it", slug: existing.slug, difficulty: "Hard", url: `https://leetcode.com/problems/${existing.slug}/` });
  });

  it("two users, same problem: one catalog row, separate details", async () => {
    await logProblemAction(fresh("Shared"));
    as(bob);
    await logProblemAction(fresh("Shared", { date: todayKey("UTC") }));
    const [bobs] = await problemsOf(bob);
    expect(await updateProblemAction(bobs.id, { title: "Bob's title", difficulty: "Hard", topics: ["DP"], url: "" })).toEqual({ ok: true });

    as(alice);
    const [alices] = await problemsOf(alice);
    expect(alices).toMatchObject({ title: `ITest ${RUN} Shared`, difficulty: "Medium", topics: ["Graphs"] });
    expect(alices.slug).toBe(bobs.slug);
    expect(alices.id).not.toBe(bobs.id);
    expect(await db().dsaProblem.count({ where: { slug: bobs.slug } })).toBe(1);
  });

  it("edits details; the link must stay on the problem's platform", async () => {
    await logProblemAction(fresh("Edit me"));
    const [p] = await problemsOf(alice);
    expect(await updateProblemAction(p.id, { title: "Edited", difficulty: "Easy", topics: ["A"], url: "https://codeforces.com/problemset/problem/1/A" })).toMatchObject({
      ok: false,
      fieldErrors: { url: expect.any(String) },
    });
    // A link to the problem's own slug keeps its identity…
    const own = `https://leetcode.com/problems/${p.slug}/`;
    expect(await updateProblemAction(p.id, { title: "Edited", difficulty: "Easy", topics: ["A"], url: own })).toEqual({ ok: true });
    expect((await problemsOf(alice))[0]).toMatchObject({ title: "Edited", difficulty: "Easy", topics: ["A"], url: own, slug: p.slug });
    // …and clearing the link keeps it too.
    expect(await updateProblemAction(p.id, { title: "Edited", difficulty: "Easy", topics: ["A"], url: "" })).toEqual({ ok: true });
    expect((await problemsOf(alice))[0]).toMatchObject({ url: null, slug: p.slug });
  });

  it("refuses every action on another user's problem or attempt", async () => {
    as(bob);
    await logProblemAction(fresh("Bob only", { date: todayKey("UTC") }));
    await logProblemAction(fresh("Bob only", { date: addDays(todayKey("UTC"), -1) }));
    const [bobs] = await problemsOf(bob);
    const before = JSON.stringify(bobs);

    as(alice);
    const attempt = bobs.attempts[0].id;
    const okAttempt = { date: addDays(today, -2), timeMinutes: 5, outcome: "Not solved" };
    for (const result of [
      await updateProblemAction(bobs.id, { title: "Hijacked", difficulty: "Easy", topics: [], url: "" }),
      await setRevisitAction(bobs.id, true),
      await addAttemptAction(bobs.id, okAttempt),
      await updateAttemptAction(attempt, okAttempt),
      await deleteAttemptAction(attempt),
      await deleteProblemAction(bobs.id),
    ]) {
      expect(result).toMatchObject({ ok: false });
    }
    as(bob);
    expect(JSON.stringify((await problemsOf(bob))[0])).toBe(before);
  });

  it("the database itself refuses an attempt on another user's problem (composite FK)", async () => {
    as(bob);
    await logProblemAction(fresh("FK", { date: todayKey("UTC") }));
    const up = await db().dsaUserProblem.findFirstOrThrow({ where: { userId: bob } });
    await expect(
      db().dsaAttempt.create({ data: { userId: alice, problemId: up.problemId, userProblemId: up.id, solvedAt: fromDateKey(today), timeMinutes: 1 } }),
    ).rejects.toThrow();
  });

  it("ignores a userId smuggled into the payload", async () => {
    await logProblemAction({ ...fresh("Smuggled"), userId: bob });
    expect(await problemsOf(bob)).toHaveLength(0);
    expect(await problemsOf(alice)).toHaveLength(1);
  });

  it("sets Revisit idempotently; racing clicks can't cancel each other out", async () => {
    await logProblemAction(fresh("Revisit"));
    const [p] = await problemsOf(alice);
    expect(await setRevisitAction(p.id, true)).toEqual({ ok: true });
    expect(await setRevisitAction(p.id, true)).toEqual({ ok: true });
    expect((await problemsOf(alice))[0].revisit).toBe(true);
    await Promise.all([setRevisitAction(p.id, false), setRevisitAction(p.id, false)]);
    expect((await problemsOf(alice))[0].revisit).toBe(false);
    expect(await setRevisitAction(p.id, "true")).toMatchObject({ ok: false });
  });

  it("a problem logged by title isn't duplicated when it's later logged by link (and vice versa)", async () => {
    await logProblemAction(fresh("Title first"));
    await logProblemAction(fresh("Title first", { url: `https://leetcode.com/problems/itest-${RUN}-title-first-full-name/`, date: addDays(today, -1) }));
    let problems = await problemsOf(alice);
    expect(problems).toHaveLength(1);
    expect(problems[0].attempts).toHaveLength(2);

    await logProblemAction(fresh("Link first", { url: `https://leetcode.com/problems/itest-${RUN}-link-first-slug/` }));
    await logProblemAction(fresh("Link first")); // same title, no link
    problems = await problemsOf(alice);
    expect(problems).toHaveLength(2);
    expect(problems.find((p) => p.title.endsWith("Link first"))?.attempts).toHaveLength(2);
  });

  it("editing the link to a different problem moves the entry and its attempts; refused if already tracked", async () => {
    await logProblemAction(fresh("Movable"));
    await logProblemAction(fresh("Movable", { date: addDays(today, -1) }));
    await logProblemAction(fresh("Other", { url: `https://leetcode.com/problems/itest-${RUN}-other/` }));
    const movable = (await problemsOf(alice)).find((p) => p.title.endsWith("Movable"))!;
    const oldCatalog = await db().dsaProblem.findFirstOrThrow({ where: { slug: movable.slug } });

    const details = { title: movable.title, difficulty: "Medium", topics: [], url: `https://leetcode.com/problems/itest-${RUN}-movable-real/` };
    expect(await updateProblemAction(movable.id, details)).toEqual({ ok: true });
    const moved = (await problemsOf(alice)).find((p) => p.id === movable.id)!;
    expect(moved.slug).toBe(`itest-${RUN}-movable-real`);
    const up = await db().dsaUserProblem.findUniqueOrThrow({ where: { id: movable.id } });
    expect(await db().dsaAttempt.count({ where: { userProblemId: movable.id, problemId: up.problemId } })).toBe(2);
    expect(await db().dsaProblem.findUniqueOrThrow({ where: { id: oldCatalog.id } })).toEqual(oldCatalog); // old catalog row untouched

    // Pointing it at a problem the user already tracks is refused and changes nothing.
    const clash = await updateProblemAction(movable.id, { ...details, url: `https://leetcode.com/problems/itest-${RUN}-other/` });
    expect(clash).toMatchObject({ ok: false, fieldErrors: { url: expect.stringMatching(/already track/) } });
    expect((await problemsOf(alice)).find((p) => p.id === movable.id)?.slug).toBe(`itest-${RUN}-movable-real`);
  });

  it("the dashboard's SQL counts equal the DSA page's numbers", async () => {
    await logProblemAction(fresh("Count A"));
    await logProblemAction(fresh("Count A", { outcome: "Not solved", date: addDays(today, -1) }));
    await logProblemAction(fresh("Count B", { outcome: "Not solved" }));
    await logProblemAction(fresh("Count C", { outcome: "Solved with help", date: addDays(today, -10) }));
    await logProblemAction(fresh("Count D", { date: addDays(today, -6) }));
    const all = await problemsOf(alice);
    expect(await getDsaCounts(alice, today)).toEqual({ solved: solvedProblems(all).length, solvedThisWeek: solvedInLastDays(all, today, 7) });
    expect(await getDsaCounts(alice, today)).toEqual({ solved: 3, solvedThisWeek: 2 });
  });

  it("adds, edits and deletes attempts, but never the last one", async () => {
    await logProblemAction(fresh("Attempts"));
    const [p] = await problemsOf(alice);
    expect(await deleteAttemptAction(p.attempts[0].id)).toMatchObject({ ok: false, message: expect.stringMatching(/only attempt/) });

    expect(await addAttemptAction(p.id, { date: addDays(today, -3), timeMinutes: 40, outcome: "Not solved" })).toEqual({ ok: true });
    let [after] = await problemsOf(alice);
    expect(after.attempts).toHaveLength(2);
    const older = after.attempts[1];
    expect(await updateAttemptAction(older.id, { date: addDays(today, -4), timeMinutes: 35, outcome: "Solved with help" })).toEqual({ ok: true });
    [after] = await problemsOf(alice);
    expect(after.attempts[1]).toMatchObject({ id: older.id, date: addDays(today, -4), timeMinutes: 35, outcome: "Solved with help" });

    expect(await deleteAttemptAction(older.id)).toEqual({ ok: true });
    expect((await problemsOf(alice))[0].attempts).toHaveLength(1);
  });

  it("two simultaneous deletes can't remove the last two attempts", async () => {
    await logProblemAction(fresh("Race delete"));
    const [p] = await problemsOf(alice);
    await addAttemptAction(p.id, { date: addDays(today, -1), timeMinutes: 10, outcome: "Solved" });
    const ids = (await problemsOf(alice))[0].attempts.map((a) => a.id);
    await Promise.all(ids.map((id) => deleteAttemptAction(id)));
    expect((await problemsOf(alice))[0].attempts).toHaveLength(1);
  });

  it("deleting a problem removes its attempts but keeps the catalog row", async () => {
    await logProblemAction(fresh("Delete me"));
    const [p] = await problemsOf(alice);
    expect(await deleteProblemAction(p.id)).toEqual({ ok: true });
    expect(await problemsOf(alice)).toHaveLength(0);
    expect(await db().dsaAttempt.count({ where: { userProblemId: p.id } })).toBe(0);
    expect(await db().dsaProblem.count({ where: { slug: p.slug } })).toBe(1);
  });

  it("refuses future dates in the user's time zone and invalid input, writing nothing", async () => {
    expect(await logProblemAction(fresh("Future", { date: addDays(today, 1) }))).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    expect(await logProblemAction(fresh("Bad", { url: "javascript:alert(1)" }))).toMatchObject({ ok: false, fieldErrors: { url: expect.any(String) } });
    expect(await logProblemAction(fresh("Bad", { timeMinutes: "25" }))).toMatchObject({ ok: false });
    expect(await logProblemAction(null)).toMatchObject({ ok: false });
    expect(await problemsOf(alice)).toHaveLength(0);
  });

  it("enforces the attempts-per-day cap, even under concurrency", async () => {
    await logProblemAction(fresh("Cap"));
    const up = await db().dsaUserProblem.findFirstOrThrow({ where: { userId: alice } });
    await db().dsaAttempt.createMany({
      data: Array.from({ length: DSA_LIMITS.attemptsPerDay - 2 }, () => ({ userId: alice, problemId: up.problemId, userProblemId: up.id, solvedAt: fromDateKey(today), timeMinutes: 1 })),
    });
    const results = await Promise.all(Array.from({ length: 4 }, () => addAttemptAction(up.id, { date: today, timeMinutes: 2, outcome: "Solved" })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db().dsaAttempt.count({ where: { userId: alice, solvedAt: fromDateKey(today) } })).toBe(DSA_LIMITS.attemptsPerDay);
  });

  it("logging the same NEW problem 4 times at once: one problem, four attempts", async () => {
    const results = await Promise.all(Array.from({ length: 4 }, (_, i) => logProblemAction(fresh("Race", { timeMinutes: 10 + i }))));
    expect(results.every((r) => r.ok)).toBe(true);
    const problems = await problemsOf(alice);
    expect(problems).toHaveLength(1);
    expect(problems[0].attempts).toHaveLength(4);
    expect(await db().dsaProblem.count({ where: { slug: `itest-${RUN}-race` } })).toBe(1);
  });
});
