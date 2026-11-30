/**
 * Integration tests: the REAL goal Server Actions against the TEST database
 * (Neon branch devos-test). Only the session lookup and Next's `refresh()`
 * are replaced, so each test decides who is "signed in".
 * Skipped when TEST_DATABASE_URL isn't set; refuses to run against the real DB.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, fromDateKey, todayKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { getGoalPlan } from "./data/queries";
import { MAX_GOALS_PER_DAY } from "./lib/goals";
import {
  carryOverGoalsAction,
  createGoalAction,
  deleteGoalAction,
  reorderGoalsAction,
  setGoalCompletedAction,
  updateGoalAction,
} from "./actions";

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
const SCOPE = "goals";

describe.skipIf(!testUrl)("goal actions (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  // Alice plans in India; "today" for her follows Asia/Kolkata.
  const zone = "Asia/Kolkata";
  const today = todayKey(zone);
  const yesterday = addDays(today, -1);

  const db = () => getDb();
  const goalsOn = (userId: string, date: string) =>
    db().goal.findMany({ where: { userId, date: fromDateKey(date) }, orderBy: { position: "asc" }, select: { id: true, title: true, position: true, completed: true } });
  const as = (userId: string) => (session.userId = userId);

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(db(), SCOPE); // leftovers from an interrupted run
    alice = await createTestUser(db(), SCOPE, "alice");
    bob = await createTestUser(db(), SCOPE, "bob");
    await db().userSettings.create({ data: { userId: alice, timeZone: zone } });
  });

  afterAll(async () => {
    await deleteTestUsers(db(), SCOPE);
    await db().$disconnect();
    restoreEnv();
  });

  beforeEach(async () => {
    await db().goal.deleteMany({ where: { userId: { in: [alice, bob] } } });
    as(alice);
  });

  it("creates goals in order and validates input without writing", async () => {
    expect(await createGoalAction({ title: " First ", category: "DSA", date: today })).toEqual({ ok: true });
    expect(await createGoalAction({ title: "Second", category: "Career", date: today })).toEqual({ ok: true });
    expect(await goalsOn(alice, today)).toMatchObject([
      { title: "First", position: 0 },
      { title: "Second", position: 1 },
    ]);

    const bad = await createGoalAction({ title: "", category: "Chores", date: "2026-02-30" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual(["category", "date", "title"]);
    expect(await createGoalAction(null)).toMatchObject({ ok: false });
    expect(await createGoalAction({ title: "x", category: "DSA", date: addDays(today, 400) })).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
    expect(await goalsOn(alice, today)).toHaveLength(2);
  });

  it("ignores any userId in the payload: goals always belong to the session user", async () => {
    await createGoalAction({ title: "Mine", category: "DSA", date: today, userId: bob });
    expect(await goalsOn(alice, today)).toHaveLength(1);
    expect(await goalsOn(bob, today)).toHaveLength(0);
  });

  it("enforces the daily cap", async () => {
    await db().goal.createMany({
      data: Array.from({ length: MAX_GOALS_PER_DAY }, (_, i) => ({ userId: alice, title: `g${i}`, category: "DSA" as const, date: fromDateKey(today), position: i })),
    });
    expect(await createGoalAction({ title: "One too many", category: "DSA", date: today })).toMatchObject({ ok: false, message: expect.stringMatching(/up to 50/) });
    expect(await goalsOn(alice, today)).toHaveLength(MAX_GOALS_PER_DAY);
  });

  it("concurrent creates can't exceed the cap (serializable transaction)", async () => {
    await db().goal.createMany({
      data: Array.from({ length: MAX_GOALS_PER_DAY - 1 }, (_, i) => ({ userId: alice, title: `g${i}`, category: "DSA" as const, date: fromDateKey(today), position: i })),
    });
    const results = await Promise.all(Array.from({ length: 4 }, (_, i) => createGoalAction({ title: `race ${i}`, category: "DSA", date: today })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await goalsOn(alice, today)).toHaveLength(MAX_GOALS_PER_DAY);
  });

  it("edits, ticks and deletes only the session user's goals", async () => {
    as(bob);
    await createGoalAction({ title: "Bob's goal", category: "Learning", date: todayKey("UTC") });
    const [bobGoal] = await goalsOn(bob, todayKey("UTC"));

    as(alice);
    expect(await updateGoalAction(bobGoal.id, { title: "Hijacked", category: "DSA" })).toMatchObject({ ok: false });
    expect(await setGoalCompletedAction(bobGoal.id, true)).toMatchObject({ ok: false });
    expect(await deleteGoalAction(bobGoal.id)).toMatchObject({ ok: false });
    expect(await goalsOn(bob, todayKey("UTC"))).toMatchObject([{ id: bobGoal.id, title: "Bob's goal", completed: false }]);

    as(bob);
    expect(await updateGoalAction(bobGoal.id, { title: "Renamed", category: "Career" })).toEqual({ ok: true });
    expect(await setGoalCompletedAction(bobGoal.id, true)).toEqual({ ok: true });
    expect(await goalsOn(bob, todayKey("UTC"))).toMatchObject([{ title: "Renamed", completed: true }]);
    expect(await updateGoalAction(bobGoal.id, { title: "  ", category: "Career" })).toMatchObject({ ok: false, fieldErrors: { title: expect.any(String) } });
    expect(await deleteGoalAction(bobGoal.id)).toEqual({ ok: true });
    expect(await goalsOn(bob, todayKey("UTC"))).toHaveLength(0);
    expect(await deleteGoalAction(42)).toMatchObject({ ok: false });
  });

  it("reorders only with exactly the user's goals for that day", async () => {
    for (const title of ["a", "b", "c"]) await createGoalAction({ title, category: "DSA", date: today });
    const [a, b, c] = await goalsOn(alice, today);

    expect(await reorderGoalsAction({ date: today, ids: [c.id, a.id, b.id] })).toEqual({ ok: true });
    expect((await goalsOn(alice, today)).map((g) => g.title)).toEqual(["c", "a", "b"]);

    as(bob);
    await createGoalAction({ title: "bob", category: "DSA", date: todayKey("UTC") });
    const [bobGoal] = await goalsOn(bob, todayKey("UTC"));
    as(alice);
    expect(await reorderGoalsAction({ date: today, ids: [c.id, a.id, bobGoal.id] })).toMatchObject({ ok: false });
    expect(await reorderGoalsAction({ date: today, ids: [a.id, b.id] })).toMatchObject({ ok: false });
    expect(await reorderGoalsAction({ date: today, ids: "nope" })).toMatchObject({ ok: false });
    expect((await goalsOn(alice, today)).map((g) => g.title)).toEqual(["c", "a", "b"]);
    expect(await goalsOn(bob, todayKey("UTC"))).toMatchObject([{ position: 0 }]);
  });

  it("carries over unfinished goals once, keeping the originals", async () => {
    for (const title of ["Finish DSA set", "Read guide", "Update resume"]) await createGoalAction({ title, category: "DSA", date: yesterday });
    const [, read] = await goalsOn(alice, yesterday);
    await setGoalCompletedAction(read.id, true);
    await createGoalAction({ title: "Already today", category: "Career", date: today });

    expect((await getGoalPlan(alice, today)).carryOverCount).toBe(2);
    expect(await carryOverGoalsAction({ date: today })).toEqual({ ok: true });
    expect((await goalsOn(alice, today)).map((g) => [g.title, g.position])).toEqual([
      ["Already today", 0],
      ["Finish DSA set", 1],
      ["Update resume", 2],
    ]);
    expect(await goalsOn(alice, yesterday)).toHaveLength(3);

    // Again (even concurrently): nothing new.
    await Promise.all([carryOverGoalsAction({ date: today }), carryOverGoalsAction({ date: today })]);
    expect(await goalsOn(alice, today)).toHaveLength(3);
    expect((await getGoalPlan(alice, today)).carryOverCount).toBe(0);
  });

  it("ticking is idempotent: repeats keep completedAt; racing clicks end in the last state sent", async () => {
    await createGoalAction({ title: "Tick me", category: "DSA", date: today });
    const [g] = await goalsOn(alice, today);
    const completedAt = async () => (await db().goal.findUniqueOrThrow({ where: { id: g.id } })).completedAt;

    expect(await setGoalCompletedAction(g.id, true)).toEqual({ ok: true });
    const first = await completedAt();
    expect(first).not.toBeNull();
    expect(await setGoalCompletedAction(g.id, true)).toEqual({ ok: true }); // repeat: no change
    expect(await completedAt()).toEqual(first);

    // Two quick "done" clicks (a double-click) can't cancel each other out.
    await setGoalCompletedAction(g.id, false);
    await Promise.all([setGoalCompletedAction(g.id, true), setGoalCompletedAction(g.id, true)]);
    expect((await goalsOn(alice, today))[0].completed).toBe(true);

    expect(await setGoalCompletedAction(g.id, "yes")).toMatchObject({ ok: false });
    expect(await setGoalCompletedAction("missing-id", true)).toMatchObject({ ok: false });
  });

  it("carry-over never reads another user's goals", async () => {
    as(bob);
    await createGoalAction({ title: "Bob unfinished", category: "DSA", date: addDays(todayKey("UTC"), -1) });
    as(alice);
    await carryOverGoalsAction({ date: todayKey("UTC") });
    expect(await goalsOn(alice, todayKey("UTC"))).toHaveLength(0);
  });
});
