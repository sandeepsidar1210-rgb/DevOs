import assert from "node:assert/strict";
import test from "node:test";
import { duration, label, shift, totals, weeks } from "../src/lib/calendar.ts";
import { matchesProblem } from "../../shared/options.ts";

test("calendar navigation preserves civil days across leap years and DST", () => {
  assert.equal(shift("2024-03-01", -1), "2024-02-29");
  assert.equal(shift("2026-03-08", 1), "2026-03-09");
  assert.equal(shift("2026-11-01", 1), "2026-11-02");
  assert.equal(label("2026-01-01", "day"), "Thu");
  assert.equal(duration(121), "2h 1m");
});

test("rolling week and month-to-date use the selected date including zero days", () => {
  const days = Array.from({ length: 91 }, (_, i) => ({ date: shift("2026-01-03", i - 90), minutes: i === 90 ? 0 : 30 }));
  assert.deepEqual(totals(days), { daily: 0, weekly: 180, monthly: 60 });
  assert.deepEqual(totals([]), { daily: 0, weekly: 0, monthly: 0 });
  const grid = weeks(days);
  assert.deepEqual(grid.flat().filter(Boolean), days);
  assert.equal(grid.at(-1)?.[5]?.date, "2026-01-03");
  assert.equal(grid.at(-1)?.[6], null);
});

test("DSA combines topic or title search with status, platform and difficulty", () => {
  const p = { title: "Linked list", topics: ["Fast pointers"], platform: "LeetCode", difficulty: "Medium" };
  const filters = { query: "  POINTER ", status: "Revisit", difficulty: "All", platform: p.platform };
  assert.equal(matchesProblem(p, "Revisit", filters), true);
  assert.equal(matchesProblem(p, "Solved", filters), false);
  assert.equal(matchesProblem(p, "Revisit", { ...filters, difficulty: "Easy" }), false);
});
