import "server-only";
import { addDays, fromDateKey, toDateKey, todayKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { getProblems } from "@/features/dsa/data/get-problems";
import { solvedInLastDays } from "@/features/dsa/lib/stats";
import { countTasksCompletedBetween, getProjects } from "@/features/projects/data/queries";
import { isActive } from "@/features/projects/lib/progress";
import { formatChange, percentChange } from "@/features/reports/lib/compare";
import { WEEKLY_TARGETS } from "../config";
import { bestStreak, buildActivityDays, currentStreak, formatHours, totalMinutes } from "../lib/metrics";
import type { DailyGoal, DashboardData } from "../types";
import { activityCategoryMap, goalCategoryMap } from "./mappers";


/**
 * Everything the dashboard shows, computed from the user's own rows.
 * Queries run in parallel; derived numbers come from pure, tested helpers.
 */
export async function getDashboardData(userId: string): Promise<DashboardData> {
  const db = getDb();
  const today = todayKey();
  const chartStart = addDays(today, -13); // last 14 days
  const weekStart = addDays(today, -6); // last 7 days
  const prevWeekStart = addDays(today, -13);

  const [activityRows, activeDayRows, goals, problems, projects, tasksShipped] = await Promise.all([
    // Minutes per day and category for the chart window (SQL does the summing).
    db.activityLog.groupBy({
      by: ["date", "category"],
      where: { userId, date: { gte: fromDateKey(chartStart), lte: fromDateKey(today) } },
      _sum: { minutes: true },
    }),
    // Every day with any activity, for streaks.
    db.activityLog.groupBy({ by: ["date"], where: { userId, minutes: { gt: 0 } } }),
    db.goal.findMany({ where: { userId, date: fromDateKey(today) }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    getProblems(userId),
    getProjects(userId),
    countTasksCompletedBetween(userId, fromDateKey(weekStart), fromDateKey(addDays(today, 1))),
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

  const dailyGoals: DailyGoal[] = goals.map((g) => ({
    id: g.id,
    title: g.title,
    category: goalCategoryMap.toUi(g.category),
    completed: g.completed,
  }));

  return {
    today,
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
        value: String(problems.length),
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
    goals: dailyGoals,
    projects: projects.slice(0, 4),
    weeklyTargets: [
      { id: "coding", label: "Coding hours", current: Math.round((minutesThisWeek / 60) * 10) / 10, target: WEEKLY_TARGETS.codingMinutes / 60, unit: "h" },
      { id: "dsa", label: "DSA problems", current: solvedThisWeek, target: WEEKLY_TARGETS.dsaProblems, unit: "" },
      { id: "tasks", label: "Project tasks shipped", current: tasksShipped, target: WEEKLY_TARGETS.tasksShipped, unit: "" },
      {
        id: "learning",
        label: "Learning sessions",
        current: thisWeek.filter((d) => d.learning > 0).length,
        target: WEEKLY_TARGETS.learningSessions,
        unit: "",
      },
    ],
  };
}
