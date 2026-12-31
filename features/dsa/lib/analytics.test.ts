import { expect, it } from "vitest";
import type { UserProblem } from "../types";
import { practiceMetrics } from "./analytics";

const solved = (date: string) => ({ id: date, date, outcome: "Solved" as const, timeMinutes: 12 });
const problem: UserProblem = {
  id: "one",
  slug: "one",
  title: "One",
  difficulty: "Medium",
  platform: "LeetCode",
  topics: ["Arrays"],
  revisit: true,
  url: null,
  attempts: [solved("2026-01-01"), solved("2026-01-01"), solved("2026-01-02")],
};
it("counts one problem per day, per week and per lifetime despite repeats", () => {
  const stats = practiceMetrics([problem], "2026-01-03");
  expect(stats).toMatchObject({
    streak: 2,
    best: 2,
    active: 2,
    weekly: 1,
    today: 0,
    revisits: 1,
    difficulty: { Medium: 1 },
    topics: [{ topic: "Arrays", count: 1 }],
  });
  expect(stats.days.slice(-3).map((d) => [d.count, d.total])).toEqual([
    [1, 1],
    [1, 1],
    [0, 1],
  ]);
});
it("keeps distinct platform identities and excludes failed attempts", () => {
  const other = { ...problem, id: "two", platform: "Codeforces" as const };
  const failed = { ...problem, id: "three", attempts: [{ ...solved("2026-01-02"), outcome: "Not solved" as const }] };
  const stats = practiceMetrics([problem, other, failed], "2026-01-02");
  expect(stats.today).toBe(2);
  expect(stats.days.at(-1)?.total).toBe(2);
  expect(practiceMetrics([], "2026-01-03").streak).toBe(0);
});

it("counts an unclassified GitHub solve without inventing a submission or duration", () => {
  const stats = practiceMetrics([{ ...problem, difficulty: "Unknown", topics: [],
    attempts: [{ ...solved("2026-02-01"), repository: true, timeMinutes: 0 }] }], "2026-02-01");
  expect(stats).toMatchObject({ today: 1, weekly: 1, streak: 1, recent: [], topics: [],
    difficulty: { Unknown: 1, Easy: 0, Medium: 0, Hard: 0 },
    repositoryActivity: [{title:"One", date:"2026-02-01"}] });
});
