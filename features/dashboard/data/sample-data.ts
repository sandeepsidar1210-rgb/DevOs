/**
 * ⚠️ SAMPLE DATA — NOT REAL ⚠️
 * Hand-written placeholder values so the dashboard UI can be built before
 * the database exists (Milestone 3). Nothing here comes from GitHub, a DB
 * or any API. The UI shows a "Sample data" badge while this file is used.
 */
import type { DashboardData } from "../types";

export const sampleDashboardData: DashboardData = {
  referenceDate: "2026-11-21",

  stats: [
    { id: "codingTime", label: "Coding time", value: "18.5h", change: "+12% vs last week", trend: "up" },
    { id: "dsaSolved", label: "DSA solved", value: "142", change: "+9 this week", trend: "up" },
    { id: "activeProjects", label: "Active projects", value: "4", change: "1 shipping soon", trend: "neutral" },
    { id: "streak", label: "Current streak", value: "12 days", change: "Best: 21 days", trend: "neutral" },
  ],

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

  projects: [
    {
      id: "p1",
      name: "DevOS",
      description: "Personal developer command center",
      status: "In progress",
      stack: ["Next.js", "TypeScript", "Prisma"],
      progress: 18,
      updatedAt: "2026-11-21T09:30:00Z",
    },
    {
      id: "p2",
      name: "Campus Events API",
      description: "REST API for college event registrations",
      status: "Shipping",
      stack: ["Node.js", "Express", "PostgreSQL"],
      progress: 86,
      updatedAt: "2026-11-20T17:10:00Z",
    },
    {
      id: "p3",
      name: "Algo Visualizer",
      description: "Step-through visualisations of sorting algorithms",
      status: "In progress",
      stack: ["React", "Canvas"],
      progress: 54,
      updatedAt: "2026-11-18T12:00:00Z",
    },
    {
      id: "p4",
      name: "Expense Splitter",
      description: "Split shared expenses with friends",
      status: "Paused",
      stack: ["React Native", "Firebase"],
      progress: 40,
      updatedAt: "2026-11-09T08:45:00Z",
    },
  ],

  weeklyTargets: [
    { id: "w1", label: "Coding hours", current: 18.5, target: 20, unit: "h" },
    { id: "w2", label: "DSA problems", current: 9, target: 15, unit: "" },
    { id: "w3", label: "Project tasks shipped", current: 7, target: 8, unit: "" },
    { id: "w4", label: "Learning sessions", current: 3, target: 3, unit: "" },
  ],
};
