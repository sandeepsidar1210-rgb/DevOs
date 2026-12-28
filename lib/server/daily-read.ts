import "server-only";
import { getGoalPlan } from "@/features/goals/data/queries";
import { getActivityEntries, getProjectOptions } from "@/features/activity/data/queries";
import { getDsaCounts, getUserProblems } from "@/features/dsa/data/queries";
import { problemStatus, solvedProblems } from "@/features/dsa/lib/problems";
import { addDays, dateRange, fromDateKey, toDateKey, todayKey } from "@/lib/dates";
import type { Daily } from "@/shared/daily";
import { getPreferences, getUserToday } from "./preferences";
import { getDb } from "./db";

async function minutes(userId: string, date: string, length: number) {
  const start = addDays(date, 1 - length);
  const rows = await getDb().activityLog.groupBy({
    by: ["date"], where: { userId, date: { gte: fromDateKey(start), lte: fromDateKey(date) } },
    _sum: { minutes: true },
  });
  const totals = new Map(rows.map(row => [toDateKey(row.date), row._sum.minutes ?? 0]));
  return dateRange(start, date).map(date => ({ date, minutes: totals.get(date) ?? 0 }));
}

export async function todayView(userId: string): Promise<Daily["today"]> {
  const { timeZone, targetCodingMinutes, targetDsaProblems } = await getPreferences(userId);
  const today = todayKey(timeZone);
  const [plan, week, recent, counts] = await Promise.all([
    getGoalPlan(userId, today), minutes(userId, today, 7),
    getActivityEntries(userId, "2000-01-01", today, 4), getDsaCounts(userId, today),
  ]);
  return { today, timeZone, targetCodingMinutes, targetDsaProblems, goals: plan.goals, week, recent, ...counts };
}

export async function goalsView(userId: string, selected?: string): Promise<Daily["goals"]> {
  const clock = await getUserToday(userId);
  const date = selected ?? clock.today;
  const [plan, totals] = await Promise.all([
    getGoalPlan(userId, date),
    getDb().goal.groupBy({ by: ["completed"], where: { userId }, _count: true }),
  ]);
  return { ...clock, date, goals: plan.goals, total: totals.reduce((sum, row) => sum + row._count, 0),
    completed: totals.find(row => row.completed)?._count ?? 0 };
}

export async function activityView(userId: string, selected?: string): Promise<Daily["activity"]> {
  const clock = await getUserToday(userId);
  const date = selected ?? clock.today;
  const [days, entries, projects] = await Promise.all([
    minutes(userId, date, 91), getActivityEntries(userId, addDays(date, -6), date), getProjectOptions(userId),
  ]);
  return { ...clock, date, days, entries, projects };
}

export async function dsaView(userId: string): Promise<Daily["dsa"]> {
  const [clock, problems] = await Promise.all([getUserToday(userId), getUserProblems(userId)]);
  return { ...clock, solved: solvedProblems(problems).length,
    // Keep the strict M12/M13 wire shape for already-installed clients.
    problems: problems.map(p => ({
      id:p.id, title:p.title, slug:p.slug, difficulty:p.difficulty, platform:p.platform, topics:p.topics,
      url:p.url, revisit:p.revisit, status:problemStatus(p),
      attempts:p.attempts.map(({id,date,timeMinutes,outcome}) => ({ id,date,timeMinutes,outcome })),
    })) };
}
