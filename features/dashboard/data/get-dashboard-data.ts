import { getProblems } from "@/features/dsa/data/get-problems";
import { solvedInLastDays } from "@/features/dsa/lib/stats";
import { SAMPLE_TODAY } from "@/lib/sample-data";
import type { DashboardData } from "../types";
import { sampleDashboardData as sample } from "./sample-data";

/**
 * Data-access entry point for the dashboard.
 *
 * The dashboard is an *aggregator*: DSA numbers come from the DSA module's
 * own data function, so every page shows the same figures. Project widgets
 * read the client-side projects store directly (localStorage until
 * Milestone 3), so they aren't part of this server-side payload.
 */
export async function getDashboardData(): Promise<DashboardData> {
  const problems = await getProblems();

  const solvedThisWeek = solvedInLastDays(problems, SAMPLE_TODAY, 7);

  return {
    referenceDate: SAMPLE_TODAY,
    stats: [
      { id: "codingTime", label: "Coding time", value: sample.codingTime.value, change: sample.codingTime.change, trend: "up" },
      { id: "dsaSolved", label: "DSA solved", value: String(problems.length), change: `+${solvedThisWeek} this week`, trend: solvedThisWeek > 0 ? "up" : "neutral" },
      { id: "streak", label: "Current streak", value: `${sample.streak.current} days`, change: `Best: ${sample.streak.best} days`, trend: "neutral" },
    ],
    activity: sample.activity,
    goals: sample.goals,
    weeklyTargets: [
      sample.weeklyTargets[0],
      { id: "dsa", label: "DSA problems", current: solvedThisWeek, target: 15, unit: "" },
      ...sample.weeklyTargets.slice(1),
    ],
  };
}
