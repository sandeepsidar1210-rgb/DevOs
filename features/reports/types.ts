export type ReportGranularity = "weekly" | "monthly";

/**
 * Totals for one week or month, derived from activity, attempts, tasks and
 * goals (lib/aggregate.ts).
 */
export interface ReportPeriod {
  /** ISO date of the first day of the period. */
  start: string;
  codingMinutes: number;
  problemsSolved: number;
  tasksCompleted: number;
  goalsCompleted: number;
  goalsSet: number;
}

export interface ReportsData {
  weekly: ReportPeriod[];
  monthly: ReportPeriod[];
}
