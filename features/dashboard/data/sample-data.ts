/**
 * ⚠️ SAMPLE DATA — NOT REAL ⚠️
 * Hand-written placeholder values so the dashboard UI can be built before
 * the database exists (Milestone 3). Nothing here comes from GitHub, a DB
 * or any API. The UI shows a "Sample data" badge while this file is used.
 */
import type { ActivityDay, DailyGoal, WeeklyTarget } from "../types";

/** Dashboard-only sample values. DSA and project numbers come from those modules. */
export interface DashboardSampleData {
  codingTime: { value: string; change: string };
  streak: { current: number; best: number };
  activity: ActivityDay[];
  goals: DailyGoal[];
  weeklyTargets: WeeklyTarget[];
}

export const sampleDashboardData: DashboardSampleData = {
  codingTime: { value: "18.5h", change: "+12% vs last week" },
  streak: { current: 12, best: 21 },

  // Minutes per day for the last 14 days, oldest first.
  activity: [
    { date: "2026-11-08", projects: 95, dsa: 40, learning: 20 },
    { date: "2026-11-09", projects: 30, dsa: 25, learning: 45 },
    { date: "2026-11-10", projects: 120, dsa: 45, learning: 15 },
    { date: "2026-11-11", projects: 80, dsa: 60, learning: 30 },
    { date: "2026-11-12", projects: 140, dsa: 30, learning: 0 },
    { date: "2026-11-13", projects: 60, dsa: 50, learning: 40 },
    { date: "2026-11-14", projects: 20, dsa: 15, learning: 60 },
    { date: "2026-11-15", projects: 110, dsa: 55, learning: 25 },
    { date: "2026-11-16", projects: 45, dsa: 35, learning: 50 },
    { date: "2026-11-17", projects: 150, dsa: 40, learning: 20 },
    { date: "2026-11-18", projects: 90, dsa: 70, learning: 15 },
    { date: "2026-11-19", projects: 130, dsa: 45, learning: 35 },
    { date: "2026-11-20", projects: 75, dsa: 60, learning: 45 },
    { date: "2026-11-21", projects: 55, dsa: 30, learning: 20 },
  ],

  goals: [
    { id: "g1", title: "Solve 3 medium graph problems", category: "DSA", completed: true },
    { id: "g2", title: "Finish dashboard layout for DevOS", category: "Project", completed: true },
    { id: "g3", title: "Read the Next.js caching guide", category: "Learning", completed: false },
    { id: "g4", title: "Revise binary search patterns", category: "DSA", completed: false },
    { id: "g5", title: "Update resume project section", category: "Career", completed: false },
  ],

  weeklyTargets: [
    { id: "w1", label: "Coding hours", current: 18.5, target: 20, unit: "h" },
    { id: "w3", label: "Project tasks shipped", current: 7, target: 8, unit: "" },
    { id: "w4", label: "Learning sessions", current: 3, target: 3, unit: "" },
  ],
};
