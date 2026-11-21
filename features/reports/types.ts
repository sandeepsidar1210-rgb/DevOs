export type ReportGranularity = "weekly" | "monthly";

/**
 * Totals for one week or month. In Milestone 8 these are computed with SQL
 * aggregates over `ActivityLog`, `DsaAttempt`, `ProjectTask` and `Goal`.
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
