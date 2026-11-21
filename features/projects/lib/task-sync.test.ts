import { describe, expect, it } from "vitest";
import { completedAtFor, planTaskSync } from "./task-sync";

const now = new Date("2026-11-21T10:00:00Z");
const earlier = new Date("2026-11-20T08:00:00Z");

describe("completedAtFor", () => {
  it("stamps newly completed tasks, keeps existing stamps, clears un-done tasks", () => {
    expect(completedAtFor(true, undefined, now)).toBe(now);
    expect(completedAtFor(true, { id: "a", done: false, completedAt: null }, now)).toBe(now);
    expect(completedAtFor(true, { id: "a", done: true, completedAt: earlier }, now)).toBe(earlier);
    expect(completedAtFor(false, { id: "a", done: true, completedAt: earlier }, now)).toBeNull();
  });
});

describe("planTaskSync", () => {
  const stored = [
    { id: "t1", done: true, completedAt: earlier },
    { id: "t2", done: false, completedAt: null },
    { id: "t3", done: false, completedAt: null },
  ];

  it("updates kept tasks in submitted order, creates new ones, deletes missing ones", () => {
    const plan = planTaskSync(
      stored,
      [
        { id: "t2", title: "Second, now first", done: true },
        { id: "new-client-id", title: "Brand new", done: false },
        { id: "t1", title: "First", done: true },
      ],
      now,
    );
    expect(plan.update).toEqual([
      { id: "t2", title: "Second, now first", done: true, position: 0, completedAt: now },
      { id: "t1", title: "First", done: true, position: 2, completedAt: earlier },
    ]);
    expect(plan.create).toEqual([{ title: "Brand new", done: false, position: 1, completedAt: null }]);
    expect(plan.deleteIds).toEqual(["t3"]);
  });

  it("treats ids from other projects as new tasks (no cross-project writes)", () => {
    const plan = planTaskSync(stored, [{ id: "someone-elses-task", title: "X", done: false }], now);
    expect(plan.update).toEqual([]);
    expect(plan.create).toHaveLength(1);
    expect(plan.deleteIds).toEqual(["t1", "t2", "t3"]);
  });

  it("handles a duplicated id by creating the second copy", () => {
    const plan = planTaskSync(stored, [{ id: "t1", title: "a", done: false }, { id: "t1", title: "b", done: false }], now);
    expect(plan.update.map((t) => t.title)).toEqual(["a"]);
    expect(plan.create.map((t) => t.title)).toEqual(["b"]);
  });
});
