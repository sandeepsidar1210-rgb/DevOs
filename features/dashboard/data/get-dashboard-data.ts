import "server-only";
import { addDays, fromDateKey, startOfDayInZone, toDateKey, todayKey } from "@/lib/dates";
import type { Preferences } from "@/lib/settings/preferences";
import { getDb } from "@/lib/server/db";
import { getUserProblems } from "@/features/dsa/data/queries";
import { solvedInLastDays, solvedProblems } from "@/features/dsa/lib/problems";
import { countTasksCompletedBetween, getProjects } from "@/features/projects/data/queries";
import { isActive } from "@/features/projects/lib/progress";
import { formatChange, percentChange } from "@/features/reports/lib/compare";
import { bestStreak, buildActivityDays, currentStreak, formatHours, totalMinutes } from "../lib/metrics";
import type { DashboardData } from "../types";
import { activityCategoryMap } from "./mappers";

/**
 * Everything the dashboard shows (except goals, see features/goals), computed
 * from the user's own rows. "Today" and "this week" follow the user's time
 * zone; targets come from their preferences. Queries run in parallel; derived
 * numbers come from pure, tested helpers.
 */
export async function getDashboardData(userId: string, preferences: Preferences, today: string = todayKey(preferences.timeZone)): Promise<DashboardData> {
  const db = getDb();
  const { timeZone } = preferences;
  const chartStart = addDays(today, -13); // last 14 days
  const weekStart = addDays(today, -6); // last 7 days
  const prevWeekStart = addDays(today, -13);

  const [activityRows, activeDayRows, problems, projects, tasksShipped] = await Promise.all([
    // Minutes per day and category for the chart window (SQL does the summing).
    db.activityLog.groupBy({
      by: ["date", "category"],
      where: { userId, date: { gte: fromDateKey(chartStart), lte: fromDateKey(today) } },
      _sum: { minutes: true },
    }),
    // Every day with any activity, for streaks.
    db.activityLog.groupBy({ by: ["date"], where: { userId, minutes: { gt: 0 } } }),
    getUserProblems(userId),
    getProjects(userId),
    // completedAt is a timestamp: bound it by the user's local midnights.
    countTasksCompletedBetween(userId, startOfDayInZone(weekStart, timeZone), startOfDayInZone(addDays(today, 1), timeZone)),
  ]);

  const activity = buildActivityDays(
    activityRows.map((r) => ({ date: toDateKey(r.date), category: activityCategoryMap.toUi(r.category), minutes: r._sum.minutes ?? 0 })),
    chartStart,
    today,
  );
  const thisWeek = activity.filter((d) => d.date >= weekStart);
  const lastWeek = activity.filter((d) => d.date >= prevWeekStart && d.date < weekStart);
  const minutesThisWeek = thisWeek.reduce((s, d) => s + totalMinutes(d), 0);
  const minutesLastWeek = lastWeek.reduce((s, d) => s + totalMinutes(d), 0);
  const codingChange = percentChange(minutesThisWeek, minutesLastWeek);

  const activeDates = new Set(activeDayRows.map((r) => toDateKey(r.date)));
  const streak = currentStreak(activeDates, today);
  const solvedThisWeek = solvedInLastDays(problems, today, 7);
  const active = projects.filter((p) => isActive(p.status));
  const shipping = projects.filter((p) => p.status === "Shipping").length;

  return {
    today,
    timeZone,
    stats: [
      {
        id: "codingTime",
        label: "Coding time",
        value: formatHours(minutesThisWeek),
        change: codingChange === null ? "Last 7 days" : `${formatChange(codingChange)} vs last week`,
        trend: codingChange === null || codingChange === 0 ? "neutral" : codingChange > 0 ? "up" : "down",
      },
      {
        id: "dsaSolved",
        label: "DSA solved",
        value: String(solvedProblems(problems).length),
        change: `+${solvedThisWeek} this week`,
        trend: solvedThisWeek > 0 ? "up" : "neutral",
      },
      {
        id: "activeProjects",
        label: "Active projects",
        value: String(active.length),
        change: shipping > 0 ? `${shipping} shipping soon` : "None shipping yet",
        trend: "neutral",
      },
      {
        id: "streak",
        label: "Current streak",
        value: `${streak} ${streak === 1 ? "day" : "days"}`,
        change: `Best: ${bestStreak(activeDates)} days`,
        trend: "neutral",
      },
    ],
    activity,
    projects: projects.slice(0, 4),
    weeklyTargets: [
      { id: "coding", label: "Coding hours", current: Math.round((minutesThisWeek / 60) * 10) / 10, target: preferences.targetCodingMinutes / 60, unit: "h" },
      { id: "dsa", label: "DSA problems", current: solvedThisWeek, target: preferences.targetDsaProblems, unit: "" },
      { id: "tasks", label: "Project tasks shipped", current: tasksShipped, target: preferences.targetTasksShipped, unit: "" },
      {
        id: "learning",
        label: "Learning sessions",
        current: thisWeek.filter((d) => d.learning > 0).length,
        target: preferences.targetLearningSessions,
        unit: "",
      },
    ],
  };
}
