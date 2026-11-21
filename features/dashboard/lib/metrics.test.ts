import { describe, expect, it } from "vitest";
import { bestStreak, buildActivityDays, currentStreak, formatHours, totalMinutes } from "./metrics";

describe("buildActivityDays", () => {
  it("zero-fills missing days and sums categories per day", () => {
    const days = buildActivityDays(
      [
        { date: "2026-11-19", category: "projects", minutes: 30 },
        { date: "2026-11-19", category: "projects", minutes: 15 },
        { date: "2026-11-21", category: "dsa", minutes: 40 },
        { date: "2026-11-10", category: "dsa", minutes: 999 }, // outside the range → ignored
      ],
      "2026-11-19",
      "2026-11-21",
    );
    expect(days).toEqual([
      { date: "2026-11-19", projects: 45, dsa: 0, learning: 0 },
      { date: "2026-11-20", projects: 0, dsa: 0, learning: 0 },
      { date: "2026-11-21", projects: 0, dsa: 40, learning: 0 },
    ]);
    expect(totalMinutes(days[0])).toBe(45);
  });
});

describe("streaks", () => {
  const active = new Set(["2026-11-15", "2026-11-16", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"]);

  it("counts consecutive days ending today", () => expect(currentStreak(active, "2026-11-21")).toBe(4));
  it("doesn't break the streak just because today has no activity yet", () => {
    expect(currentStreak(active, "2026-11-22")).toBe(4);
  });
  it("is 0 when yesterday and today are both inactive", () => expect(currentStreak(active, "2026-11-23")).toBe(0));
  it("finds the longest run in history", () => {
    expect(bestStreak(active)).toBe(4);
    expect(bestStreak(new Set())).toBe(0);
  });
  it("handles runs across month boundaries", () => {
    expect(currentStreak(new Set(["2026-10-31", "2026-11-01"]), "2026-11-01")).toBe(2);
  });
});

describe("formatHours", () => {
  it.each([
    [1110, "18.5h"],
    [120, "2h"],
    [0, "0h"],
    [100, "1.7h"],
  ])("%i min → %s", (minutes, expected) => expect(formatHours(minutes)).toBe(expected));
});
