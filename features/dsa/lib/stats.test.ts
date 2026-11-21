import { describe, expect, it } from "vitest";
import type { ProblemLog } from "../types";
import { averageTime, countByDifficulty, filterProblems, solvedInLastDays, topicCoverage } from "./stats";

// Small factory so each test only spells out the fields it cares about.
const problem = (overrides: Partial<ProblemLog>): ProblemLog => ({
  id: "x",
  title: "Two Sum",
  platform: "LeetCode",
  difficulty: "Easy",
  topics: ["Arrays"],
  solvedAt: "2026-11-21",
  timeMinutes: 10,
  status: "Solved",
  ...overrides,
});

const problems = [
  problem({ id: "1", title: "Two Sum", difficulty: "Easy", topics: ["Arrays", "Hashing"], solvedAt: "2026-11-21", timeMinutes: 10 }),
  problem({ id: "2", title: "Number of Islands", difficulty: "Medium", topics: ["Graphs"], solvedAt: "2026-11-16", timeMinutes: 30, status: "Revisit" }),
  problem({ id: "3", title: "Trapping Rain Water", difficulty: "Hard", topics: ["Arrays"], solvedAt: "2026-11-01", timeMinutes: 50 }),
];

describe("countByDifficulty", () => {
  it("counts each difficulty and includes zeros", () => {
    expect(countByDifficulty(problems)).toEqual({ Easy: 1, Medium: 1, Hard: 1 });
    expect(countByDifficulty([])).toEqual({ Easy: 0, Medium: 0, Hard: 0 });
  });
});

describe("topicCoverage", () => {
  it("counts multi-topic problems once per topic, sorted by count then name", () => {
    expect(topicCoverage(problems)).toEqual([
      { topic: "Arrays", count: 2 },
      { topic: "Graphs", count: 1 },
      { topic: "Hashing", count: 1 },
    ]);
  });
});

describe("filterProblems", () => {
  const all = { query: "", difficulty: "All", status: "All" } as const;

  it("returns everything with no filters", () => expect(filterProblems(problems, all)).toHaveLength(3));
  it("filters by difficulty", () => {
    expect(filterProblems(problems, { ...all, difficulty: "Medium" }).map((p) => p.id)).toEqual(["2"]);
  });
  it("filters by status", () => {
    expect(filterProblems(problems, { ...all, status: "Revisit" }).map((p) => p.id)).toEqual(["2"]);
  });
  it("searches titles and topics, case-insensitively and trimmed", () => {
    expect(filterProblems(problems, { ...all, query: "  ISLANDS " }).map((p) => p.id)).toEqual(["2"]);
    expect(filterProblems(problems, { ...all, query: "hash" }).map((p) => p.id)).toEqual(["1"]);
  });
  it("combines filters with AND", () => {
    expect(filterProblems(problems, { query: "arrays", difficulty: "Hard", status: "All" }).map((p) => p.id)).toEqual(["3"]);
  });
});

describe("solvedInLastDays / averageTime", () => {
  it("counts problems in the window", () => expect(solvedInLastDays(problems, "2026-11-21", 7)).toBe(2));
  it("averages time and handles empty lists", () => {
    expect(averageTime(problems)).toBe(30);
    expect(averageTime([])).toBe(0);
  });
});
