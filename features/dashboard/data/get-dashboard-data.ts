import { getProblems } from "@/features/dsa/data/get-problems";
import { solvedInLastDays } from "@/features/dsa/lib/stats";
import { getProjects } from "@/features/projects/data/get-projects";
import { isActive } from "@/features/projects/lib/progress";
import { SAMPLE_TODAY } from "@/lib/sample-data";
import type { DashboardData } from "../types";
import { sampleDashboardData as sample } from "./sample-data";

/**
 * Data-access entry point for the dashboard.
 *
 * The dashboard is an *aggregator*: DSA and project numbers come from those
 * modules' own data functions, so every page shows the same figures. In
 * Milestone 3 each of those functions queries the database, and this one
 * keeps working unchanged. `Promise.all` runs the reads in parallel.
 */
export async function getDashboardData(): Promise<DashboardData> {
  const [problems, projects] = await Promise.all([getProblems(), getProjects()]);

  const solvedThisWeek = solvedInLastDays(problems, SAMPLE_TODAY, 7);
  const activeProjects = projects.filter((p) => isActive(p.status));
  const shipping = projects.filter((p) => p.status === "Shipping").length;

  return {
    referenceDate: SAMPLE_TODAY,
    stats: [
      { id: "codingTime", label: "Coding time", value: sample.codingTime.value, change: sample.codingTime.change, trend: "up" },
      { id: "dsaSolved", label: "DSA solved", value: String(problems.length), change: `+${solvedThisWeek} this week`, trend: solvedThisWeek > 0 ? "up" : "neutral" },
      { id: "activeProjects", label: "Active projects", value: String(activeProjects.length), change: shipping > 0 ? `${shipping} shipping soon` : "None shipping yet", trend: "neutral" },
      { id: "streak", label: "Current streak", value: `${sample.streak.current} days`, change: `Best: ${sample.streak.best} days`, trend: "neutral" },
    ],
    activity: sample.activity,
    goals: sample.goals,
    projects: projects.slice(0, 4),
    weeklyTargets: [
      sample.weeklyTargets[0],
      { id: "dsa", label: "DSA problems", current: solvedThisWeek, target: 15, unit: "" },
      ...sample.weeklyTargets.slice(1),
    ],
  };
}
