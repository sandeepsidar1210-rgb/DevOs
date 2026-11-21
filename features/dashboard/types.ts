/**
 * Domain types for the dashboard.
 * These describe the shape the UI needs. In Milestone 3 the data-access
 * layer will build these same shapes from Prisma queries, so the
 * components won't need to change.
 */

export interface OverviewStat {
  id: "codingTime" | "dsaSolved" | "activeProjects" | "streak";
  label: string;
  value: string;
  /** Short context line, e.g. "+12% vs last week". */
  change: string;
  trend: "up" | "down" | "neutral";
}

/** Minutes coded on one day, split by what the time was spent on. */
export interface ActivityDay {
  /** ISO date, `YYYY-MM-DD`. */
  date: string;
  projects: number;
  dsa: number;
  learning: number;
}

export type GoalCategory = "DSA" | "Project" | "Learning" | "Career";

export interface DailyGoal {
  id: string;
  title: string;
  category: GoalCategory;
  completed: boolean;
}

export type ProjectStatus = "Planning" | "In progress" | "Shipping" | "Paused";

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  stack: string[];
  /** 0–100 */
  progress: number;
  /** ISO datetime of last activity. */
  updatedAt: string;
}

export interface WeeklyTarget {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: string;
}

export interface DashboardData {
  /** The "today" the sample data is anchored to (ISO date). */
  referenceDate: string;
  stats: OverviewStat[];
  activity: ActivityDay[];
  goals: DailyGoal[];
  projects: ProjectSummary[];
  weeklyTargets: WeeklyTarget[];
}
