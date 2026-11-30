/**
 * DEMO SEED DATA — invented records for the demo user (prisma/seed.ts).
 * Dates are written relative to SEED_ANCHOR_DATE and shifted to "today"
 * when the seed runs, so the demo always looks current.
 * Problem titles are real, well-known practice problems; the log is invented.
 */
import type { Difficulty, Platform } from "@/features/dsa/types";

/** One seeded entry: a problem solved once ("Revisit" = solved, flagged to practise again). */
export interface SampleProblem {
  id: string;
  title: string;
  platform: Platform;
  difficulty: Difficulty;
  topics: string[];
  /** ISO date `YYYY-MM-DD`. */
  solvedAt: string;
  timeMinutes: number;
  status: "Solved" | "Revisit";
}

export const sampleProblems: SampleProblem[] = [
  { id: "d1", title: "Two Sum", platform: "LeetCode", difficulty: "Easy", topics: ["Arrays", "Hashing"], solvedAt: "2026-11-01", timeMinutes: 10, status: "Solved" },
  { id: "d2", title: "Valid Anagram", platform: "LeetCode", difficulty: "Easy", topics: ["Hashing"], solvedAt: "2026-11-02", timeMinutes: 8, status: "Solved" },
  { id: "d3", title: "Group Anagrams", platform: "LeetCode", difficulty: "Medium", topics: ["Hashing"], solvedAt: "2026-11-02", timeMinutes: 22, status: "Solved" },
  { id: "d4", title: "Top K Frequent Elements", platform: "LeetCode", difficulty: "Medium", topics: ["Heap", "Hashing"], solvedAt: "2026-11-03", timeMinutes: 25, status: "Solved" },
  { id: "d5", title: "Product of Array Except Self", platform: "LeetCode", difficulty: "Medium", topics: ["Arrays"], solvedAt: "2026-11-04", timeMinutes: 30, status: "Revisit" },
  { id: "d6", title: "Valid Parentheses", platform: "LeetCode", difficulty: "Easy", topics: ["Stack"], solvedAt: "2026-11-05", timeMinutes: 9, status: "Solved" },
  { id: "d7", title: "Longest Substring Without Repeating Characters", platform: "LeetCode", difficulty: "Medium", topics: ["Sliding Window", "Hashing"], solvedAt: "2026-11-06", timeMinutes: 28, status: "Solved" },
  { id: "d8", title: "Container With Most Water", platform: "LeetCode", difficulty: "Medium", topics: ["Two Pointers"], solvedAt: "2026-11-07", timeMinutes: 18, status: "Solved" },
  { id: "d9", title: "3Sum", platform: "LeetCode", difficulty: "Medium", topics: ["Two Pointers", "Arrays"], solvedAt: "2026-11-08", timeMinutes: 35, status: "Revisit" },
  { id: "d10", title: "Reverse Linked List", platform: "LeetCode", difficulty: "Easy", topics: ["Linked List"], solvedAt: "2026-11-09", timeMinutes: 7, status: "Solved" },
  { id: "d11", title: "Merge k Sorted Lists", platform: "LeetCode", difficulty: "Hard", topics: ["Linked List", "Heap"], solvedAt: "2026-11-10", timeMinutes: 45, status: "Revisit" },
  { id: "d12", title: "Binary Search", platform: "LeetCode", difficulty: "Easy", topics: ["Binary Search"], solvedAt: "2026-11-11", timeMinutes: 6, status: "Solved" },
  { id: "d13", title: "Search in Rotated Sorted Array", platform: "LeetCode", difficulty: "Medium", topics: ["Binary Search"], solvedAt: "2026-11-12", timeMinutes: 32, status: "Solved" },
  { id: "d14", title: "Kadane's Algorithm", platform: "GeeksforGeeks", difficulty: "Medium", topics: ["Arrays", "DP"], solvedAt: "2026-11-13", timeMinutes: 15, status: "Solved" },
  { id: "d15", title: "Kth Largest Element in an Array", platform: "LeetCode", difficulty: "Medium", topics: ["Heap"], solvedAt: "2026-11-14", timeMinutes: 20, status: "Solved" },
  { id: "d16", title: "Maximum Depth of Binary Tree", platform: "LeetCode", difficulty: "Easy", topics: ["Trees"], solvedAt: "2026-11-15", timeMinutes: 8, status: "Solved" },
  { id: "d17", title: "Number of Islands", platform: "LeetCode", difficulty: "Medium", topics: ["Graphs"], solvedAt: "2026-11-16", timeMinutes: 24, status: "Solved" },
  { id: "d18", title: "Course Schedule", platform: "LeetCode", difficulty: "Medium", topics: ["Graphs"], solvedAt: "2026-11-16", timeMinutes: 38, status: "Revisit" },
  { id: "d19", title: "Clone Graph", platform: "LeetCode", difficulty: "Medium", topics: ["Graphs"], solvedAt: "2026-11-17", timeMinutes: 26, status: "Solved" },
  { id: "d20", title: "Climbing Stairs", platform: "LeetCode", difficulty: "Easy", topics: ["DP"], solvedAt: "2026-11-18", timeMinutes: 10, status: "Solved" },
  { id: "d21", title: "Coin Change", platform: "LeetCode", difficulty: "Medium", topics: ["DP"], solvedAt: "2026-11-19", timeMinutes: 40, status: "Revisit" },
  { id: "d22", title: "Rotting Oranges", platform: "LeetCode", difficulty: "Medium", topics: ["Graphs"], solvedAt: "2026-11-20", timeMinutes: 30, status: "Solved" },
  { id: "d23", title: "Subsets", platform: "LeetCode", difficulty: "Medium", topics: ["Backtracking"], solvedAt: "2026-11-21", timeMinutes: 22, status: "Solved" },
  { id: "d24", title: "Trapping Rain Water", platform: "LeetCode", difficulty: "Hard", topics: ["Two Pointers"], solvedAt: "2026-11-21", timeMinutes: 50, status: "Revisit" },
];
