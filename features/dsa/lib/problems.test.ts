import { describe, expect, it } from "vitest";
import { isWithinLastDays } from "@/lib/format";
import { sampleProblems, type SampleProblem } from "@/prisma/seed-data/dsa";
import { difficulties, type AttemptEntry, type UserProblem } from "../types";
import {
  averageSolveTime,
  countByDifficulty,
  filterProblems,
  findTrackedProblem,
  knownTopics,
  problemStatus,
  problemSummary,
  solvedInLastDays,
  sortByRecent,
  topicCoverage,
} from "./problems";

const attempt = (overrides: Partial<AttemptEntry> = {}): AttemptEntry => ({ id: "a", date: "2026-11-21", timeMinutes: 20, outcome: "Solved", ...overrides });
const problem = (overrides: Partial<UserProblem> = {}): UserProblem => ({
  id: "p",
  title: "Two Sum",
  platform: "LeetCode",
  slug: "two-sum",
  difficulty: "Easy",
  topics: ["Arrays"],
  url: null,
  revisit: false,
  attempts: [attempt()],
  ...overrides,
});

/**
 * The pre-M5b rules, frozen here as the reference (they lived in the removed
 * features/dsa/lib/stats.ts): one entry per solved problem, counted as is.
 */
const oldStats = {
  countByDifficulty: (ps: SampleProblem[]) => Object.fromEntries(difficulties.map((d) => [d, ps.filter((p) => p.difficulty === d).length])),
  topicCoverage: (ps: SampleProblem[]) => {
    const map = new Map<string, number>();
    for (const p of ps) for (const t of p.topics) map.set(t, (map.get(t) ?? 0) + 1);
    return [...map.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
  },
  filterProblems: (ps: SampleProblem[], f: { query: string; difficulty: string; status: string }) => {
    const q = f.query.trim().toLowerCase();
    return ps.filter(
      (p) =>
        (f.difficulty === "All" || p.difficulty === f.difficulty) &&
        (f.status === "All" || p.status === f.status) &&
        (q === "" || p.title.toLowerCase().includes(q) || p.topics.some((t) => t.toLowerCase().includes(q))),
    );
  },
  solvedInLastDays: (ps: SampleProblem[], ref: string, days: number) => ps.filter((p) => isWithinLastDays(p.solvedAt, ref, days)).length,
  averageTime: (ps: SampleProblem[]) => (ps.length === 0 ? 0 : ps.reduce((s, p) => s + p.timeMinutes, 0) / ps.length),
};

/** What the M5b migration does to a pre-M5b entry: one problem, one solved attempt, Revisit → flag. */
const migrated = (p: SampleProblem): UserProblem => ({
  id: p.id,
  title: p.title,
  platform: p.platform,
  slug: p.title.toLowerCase(),
  difficulty: p.difficulty,
  topics: p.topics,
  url: null,
  revisit: p.status === "Revisit",
  attempts: [{ id: `${p.id}-a`, date: p.solvedAt, timeMinutes: p.timeMinutes, outcome: "Solved" }],
});

describe("existing data gives exactly the pre-M5b numbers", () => {
  const before = sampleProblems;
  const after = sampleProblems.map(migrated);
  const today = "2026-11-21";

  it("solved count, split, coverage, average, this week", () => {
    expect(after.filter((p) => problemStatus(p) !== "Unsolved")).toHaveLength(before.length);
    expect(countByDifficulty(after)).toEqual(oldStats.countByDifficulty(before));
    expect(topicCoverage(after)).toEqual(oldStats.topicCoverage(before));
    expect(averageSolveTime(after)).toBeCloseTo(oldStats.averageTime(before), 10);
    for (const days of [1, 7, 14, 30]) expect(solvedInLastDays(after, today, days)).toBe(oldStats.solvedInLastDays(before, today, days));
  });

  it("statuses and filters", () => {
    expect(after.map(problemStatus)).toEqual(before.map((p) => p.status));
    for (const status of ["All", "Solved", "Revisit"] as const) {
      for (const difficulty of ["All", "Easy", "Medium", "Hard"] as const) {
        for (const query of ["", "tree", "dp", "two"]) {
          const oldIds = oldStats.filterProblems(before, { query, difficulty, status }).map((p) => p.id);
          const newIds = filterProblems(after, { query, difficulty, status, platform: "All" }).map((p) => p.id);
          expect(newIds).toEqual(oldIds);
        }
      }
    }
  });
});

describe("problemStatus", () => {
  it("Revisit wins, then Solved if any attempt is solved, else Unsolved", () => {
    expect(problemStatus(problem({ revisit: true, attempts: [attempt({ outcome: "Not solved" })] }))).toBe("Revisit");
    expect(problemStatus(problem({ attempts: [attempt({ outcome: "Not solved" }), attempt({ outcome: "Solved with help" })] }))).toBe("Solved");
    expect(problemStatus(problem({ attempts: [attempt({ outcome: "Not solved" })] }))).toBe("Unsolved");
    expect(problemStatus(problem({ attempts: [] }))).toBe("Unsolved");
  });
});

describe("multiple attempts", () => {
  const p = problem({
    attempts: [
      attempt({ id: "1", date: "2026-11-01", timeMinutes: 50, outcome: "Not solved" }),
      attempt({ id: "2", date: "2026-11-10", timeMinutes: 30, outcome: "Solved with help" }),
      attempt({ id: "3", date: "2026-11-20", timeMinutes: 18, outcome: "Solved" }),
    ],
  });

  it("summarises attempts: count, latest, fastest solved", () => {
    expect(problemSummary(p)).toEqual({ attemptCount: 3, lastDate: "2026-11-20", lastMinutes: 18, bestMinutes: 18 });
    expect(problemSummary(problem({ attempts: [attempt({ outcome: "Not solved", timeMinutes: 40 })] })).bestMinutes).toBeNull();
  });

  it("counts a problem once however many attempts it has", () => {
    expect(countByDifficulty([p])).toEqual({ Easy: 1, Medium: 0, Hard: 0 });
    expect(topicCoverage([p])).toEqual([{ topic: "Arrays", count: 1 }]);
  });

  it("averages time over solved attempts only", () => {
    expect(averageSolveTime([p])).toBe(24); // (30 + 18) / 2
  });

  it("this week counts a re-solve, but not an unsolved attempt", () => {
    expect(solvedInLastDays([p], "2026-11-21", 7)).toBe(1); // solved on the 20th
    const onlyFailedRecently = problem({ attempts: [attempt({ date: "2026-11-01" }), attempt({ date: "2026-11-20", outcome: "Not solved" })] });
    expect(solvedInLastDays([onlyFailedRecently], "2026-11-21", 7)).toBe(0);
  });

  it("unsolved problems don't count as solved anywhere", () => {
    const unsolved = problem({ difficulty: "Hard", topics: ["Graphs"], attempts: [attempt({ outcome: "Not solved" })] });
    expect(countByDifficulty([unsolved]).Hard).toBe(0);
    expect(topicCoverage([unsolved])).toEqual([]);
    expect(averageSolveTime([unsolved])).toBe(0);
  });
});

describe("filters, sorting, topics", () => {
  const list = [
    problem({ id: "a", title: "B", platform: "Codeforces", attempts: [attempt({ date: "2026-11-02" })] }),
    problem({ id: "b", title: "A", attempts: [attempt({ date: "2026-11-09", outcome: "Not solved" })], topics: ["DP", "arrays"] }),
  ];
  it("filters by platform and Unsolved", () => {
    expect(filterProblems(list, { query: "", difficulty: "All", status: "All", platform: "Codeforces" }).map((p) => p.id)).toEqual(["a"]);
    expect(filterProblems(list, { query: "", difficulty: "All", status: "Unsolved", platform: "All" }).map((p) => p.id)).toEqual(["b"]);
  });
  it("sorts by latest attempt", () => {
    expect(sortByRecent(list).map((p) => p.id)).toEqual(["b", "a"]);
  });
  it("lists known topics once each", () => {
    expect(knownTopics(list)).toEqual(["Arrays", "DP"]);
  });
});

describe("findTrackedProblem (the same rule on client and server)", () => {
  const mine = [
    { platform: "LeetCode" as const, slug: "two-sum", title: "Two Sum", url: "https://leetcode.com/problems/two-sum/" },
    { platform: "LeetCode" as const, slug: "two-sum-ii", title: "Two Sum II", url: null }, // logged by title only
    { platform: "Codeforces" as const, slug: "1352a", title: "Sum of Round Numbers", url: null },
  ];
  const find = (platform: "LeetCode" | "Codeforces", title: string, urlSlug: string | null) => findTrackedProblem(mine, { platform, title, urlSlug })?.slug ?? null;

  it("matches the catalog identity (link slug, else title slug)", () => {
    expect(find("LeetCode", "Anything", "two-sum")).toBe("two-sum");
    expect(find("LeetCode", "Two Sum", null)).toBe("two-sum");
  });

  it("matches by title when a problem logged by title is later logged by link", () => {
    expect(find("LeetCode", "Two Sum II", "two-sum-ii-input-array-is-sorted")).toBe("two-sum-ii");
    expect(find("LeetCode", "two sum ii", null)).toBe("two-sum-ii");
  });

  it("doesn't merge two different links that share a title", () => {
    const linked = [{ platform: "LeetCode" as const, slug: "range-sum-query-immutable", title: "Range Sum Query", url: "https://leetcode.com/problems/range-sum-query-immutable/" }];
    expect(findTrackedProblem(linked, { platform: "LeetCode", title: "Range Sum Query", urlSlug: "range-sum-query-mutable" })).toBeNull();
    expect(findTrackedProblem(linked, { platform: "LeetCode", title: "Range Sum Query", urlSlug: null })?.slug).toBe("range-sum-query-immutable");
  });

  it("never matches across platforms or on an empty title", () => {
    expect(find("Codeforces", "Two Sum", null)).toBeNull();
    expect(find("LeetCode", "Sum of Round Numbers", null)).toBeNull();
    expect(find("LeetCode", "???", null)).toBeNull();
  });
});
