/**
 * ⚠️ SAMPLE DATA — NOT REAL ⚠️  (replaced by real aggregates in Milestone 8)
 * Oldest first. The last period is the current one and still in progress.
 */
import type { ReportsData } from "../types";

export const sampleReports: ReportsData = {
  weekly: [
    { start: "2026-09-28", codingMinutes: 620, problemsSolved: 5, tasksCompleted: 4, goalsCompleted: 9, goalsSet: 14 },
    { start: "2026-10-05", codingMinutes: 710, problemsSolved: 6, tasksCompleted: 5, goalsCompleted: 10, goalsSet: 14 },
    { start: "2026-10-12", codingMinutes: 540, problemsSolved: 4, tasksCompleted: 3, goalsCompleted: 8, goalsSet: 15 },
    { start: "2026-10-19", codingMinutes: 820, problemsSolved: 7, tasksCompleted: 6, goalsCompleted: 12, goalsSet: 15 },
    { start: "2026-10-26", codingMinutes: 760, problemsSolved: 6, tasksCompleted: 5, goalsCompleted: 11, goalsSet: 15 },
    { start: "2026-11-02", codingMinutes: 905, problemsSolved: 8, tasksCompleted: 6, goalsCompleted: 13, goalsSet: 16 },
    { start: "2026-11-09", codingMinutes: 990, problemsSolved: 7, tasksCompleted: 7, goalsCompleted: 14, goalsSet: 16 },
    { start: "2026-11-16", codingMinutes: 1110, problemsSolved: 8, tasksCompleted: 7, goalsCompleted: 12, goalsSet: 16 },
  ],
  monthly: [
    { start: "2026-06-01", codingMinutes: 2400, problemsSolved: 12, tasksCompleted: 10, goalsCompleted: 35, goalsSet: 60 },
    { start: "2026-07-01", codingMinutes: 2650, problemsSolved: 15, tasksCompleted: 12, goalsCompleted: 40, goalsSet: 62 },
    { start: "2026-08-01", codingMinutes: 2300, problemsSolved: 11, tasksCompleted: 9, goalsCompleted: 33, goalsSet: 60 },
    { start: "2026-09-01", codingMinutes: 2900, problemsSolved: 20, tasksCompleted: 15, goalsCompleted: 45, goalsSet: 62 },
    { start: "2026-10-01", codingMinutes: 3150, problemsSolved: 26, tasksCompleted: 21, goalsCompleted: 50, goalsSet: 64 },
    { start: "2026-11-01", codingMinutes: 2960, problemsSolved: 24, tasksCompleted: 20, goalsCompleted: 44, goalsSet: 58 },
  ],
};
