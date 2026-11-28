import type { Project } from "@/features/projects/types";

/**
 * Domain types for the dashboard: the plain, serialisable shapes the UI
 * needs. `data/get-dashboard-data.ts` builds them from database rows.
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

export interface WeeklyTarget {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: string;
}

export interface DashboardData {
  /** Today's date (`YYYY-MM-DD`) in the user's time zone; the numbers were computed for it. */
  today: string;
  /** The user's IANA time zone, for turning timestamps into their local days. */
  timeZone: string;
  stats: OverviewStat[];
  activity: ActivityDay[];
  /** Most recently active projects. */
  projects: Project[];
  weeklyTargets: WeeklyTarget[];
}
