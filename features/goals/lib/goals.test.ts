import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/validation/zod";
import {
  dayLabel,
  goalInputSchema,
  goalUpdateSchema,
  isPlannableDate,
  MAX_GOALS_PER_DAY,
  moveItem,
  planCarryOver,
  planReorder,
  reorderInputSchema,
  resolvePlannerDay,
} from "./goals";

describe("goalInputSchema", () => {
  it("trims and accepts a valid goal", () => {
    expect(goalInputSchema.parse({ title: "  Solve 3 graph problems ", category: "DSA", date: "2026-11-28" })).toEqual({
      title: "Solve 3 graph problems",
      category: "DSA",
      date: "2026-11-28",
    });
  });

  it.each([
    [{ title: "   ", category: "DSA", date: "2026-11-28" }, "title"],
    [{ title: "x".repeat(201), category: "DSA", date: "2026-11-28" }, "title"],
    [{ title: "Ok", category: "Chores", date: "2026-11-28" }, "category"],
    [{ title: "Ok", category: "DSA", date: "2026-02-30" }, "date"],
    [{ title: 5, category: "DSA", date: "2026-11-28" }, "title"],
  ])("rejects %j (field: %s)", (input, field) => {
    const r = goalInputSchema.safeParse(input);
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error))).toContain(field);
  });

  it("rejects extra-large reorder payloads", () => {
    expect(reorderInputSchema.safeParse({ date: "2026-11-28", ids: Array.from({ length: MAX_GOALS_PER_DAY + 1 }, (_, i) => `g${i}`) }).success).toBe(false);
  });
});

describe("planReorder (ownership check)", () => {
  const current = ["a", "b", "c"];

  it("returns new positions for a permutation of the same ids", () => {
    expect(planReorder(current, ["c", "a", "b"])).toEqual([
      { id: "c", position: 0 },
      { id: "a", position: 1 },
      { id: "b", position: 2 },
    ]);
  });

  it.each([
    [["a", "b", "x"], "an id that isn't one of the user's goals that day"],
    [["a", "b"], "a missing id"],
    [["a", "b", "c", "d"], "an extra id"],
    [["a", "a", "b"], "a duplicate id"],
    [[], "an empty list"],
  ])("refuses %j (%s)", (requested) => {
    expect(planReorder(current, requested)).toBeNull();
  });
});

describe("planCarryOver", () => {
  const yesterday = [
    { title: "Finish DSA set", category: "DSA" as const, completed: false },
    { title: "Read caching guide", category: "Learning" as const, completed: true },
    { title: "Update resume", category: "Career" as const, completed: false },
  ];

  it("copies only unfinished goals", () => {
    expect(planCarryOver(yesterday, [])).toEqual([
      { title: "Finish DSA set", category: "DSA" },
      { title: "Update resume", category: "Career" },
    ]);
  });

  it("is idempotent: running it twice doesn't duplicate (case-insensitive)", () => {
    const today = [{ title: "finish dsa set" }, { title: "Update Resume" }];
    expect(planCarryOver(yesterday, today)).toEqual([]);
  });

  it("respects the daily cap", () => {
    const today = Array.from({ length: MAX_GOALS_PER_DAY - 1 }, (_, i) => ({ title: `goal ${i}` }));
    expect(planCarryOver(yesterday, today)).toHaveLength(1);
    expect(planCarryOver(yesterday, [...today, { title: "one more" }])).toEqual([]);
  });

  it("doesn't duplicate within yesterday's own list either", () => {
    const dupes = [
      { title: "Same", category: "DSA" as const, completed: false },
      { title: "same ", category: "DSA" as const, completed: false },
    ];
    expect(planCarryOver(dupes, [])).toHaveLength(1);
  });
});

describe("moveItem", () => {
  it("swaps with the neighbour and ignores moves past either end", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("planning window", () => {
  const today = "2026-11-28";

  it("accepts today, the past and the future within a year", () => {
    expect(isPlannableDate(today, today)).toBe(true);
    expect(isPlannableDate("2025-11-27", today)).toBe(true); // 366 days back
    expect(isPlannableDate("2027-11-29", today)).toBe(true); // 366 days ahead
  });

  it("rejects dates outside the window and invalid dates", () => {
    expect(isPlannableDate("2025-11-26", today)).toBe(false);
    expect(isPlannableDate("2027-11-30", today)).toBe(false);
    expect(isPlannableDate("2026-02-30", today)).toBe(false);
  });

  it("resolves the ?day= param, falling back to today", () => {
    expect(resolvePlannerDay("2026-11-27", today)).toBe("2026-11-27");
    expect(resolvePlannerDay(undefined, today)).toBe(today);
    expect(resolvePlannerDay(["2026-11-27"], today)).toBe(today);
    expect(resolvePlannerDay("1999-01-01", today)).toBe(today);
    expect(resolvePlannerDay("yesterday", today)).toBe(today);
  });
});

describe("goalUpdateSchema", () => {
  it("ignores a date (goals stay on their day) and validates the rest", () => {
    expect(goalUpdateSchema.parse({ title: " New ", category: "Career", date: "2030-01-01" })).toEqual({ title: "New", category: "Career" });
    expect(goalUpdateSchema.safeParse({ title: "", category: "Career" }).success).toBe(false);
  });
});

describe("dayLabel", () => {
  it.each([
    ["2026-11-28", "Today"],
    ["2026-11-27", "Yesterday"],
    ["2026-11-29", "Tomorrow"],
    ["2026-11-25", "Wed, Nov 25"],
    ["2026-12-01", "Tue, Dec 1"],
  ])("%s → %s", (date, expected) => expect(dayLabel(date, "2026-11-28")).toBe(expected));
});
