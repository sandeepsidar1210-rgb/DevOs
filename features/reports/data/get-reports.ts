import "server-only";
import { addDays, dateKeyInZone, fromDateKey, startOfDayInZone, toDateKey, todayKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { getPreferences } from "@/lib/server/preferences";
import { SOLVED_OUTCOMES } from "@/features/dsa/data/queries";
import { buildReports, reportsSince } from "../lib/aggregate";
import type { ReportsData } from "../types";

/** Weekly and monthly totals from the user's own rows, in their time zone. Nothing is stored. */
export async function getReports(userId: string): Promise<ReportsData> {
  const { timeZone } = await getPreferences(userId);
  const today = todayKey(timeZone);
  const since = reportsSince(today);
  const days = { gte: fromDateKey(since), lte: fromDateKey(today) };
  const db = getDb();

  const [activity, solved, tasks, goals] = await Promise.all([
    db.activityLog.groupBy({ by: ["date"], where: { userId, date: days }, _sum: { minutes: true } }),
    db.dsaAttempt.findMany({ where: { userId, solvedAt: days, outcome: { in: SOLVED_OUTCOMES } }, select: { solvedAt: true, userProblemId: true } }),
    // completedAt is a timestamp: bound it by the user's local midnights.
    db.projectTask.findMany({
      where: { done: true, project: { userId }, completedAt: { gte: startOfDayInZone(since, timeZone), lt: startOfDayInZone(addDays(today, 1), timeZone) } },
      select: { completedAt: true },
    }),
    db.goal.findMany({ where: { userId, date: days }, select: { date: true, completed: true } }),
  ]);

  return buildReports(
    {
      activity: activity.map((r) => ({ date: toDateKey(r.date), minutes: r._sum.minutes ?? 0 })),
      solved: solved.map((r) => ({ date: toDateKey(r.solvedAt), problemId: r.userProblemId })),
      tasks: tasks.flatMap((t) => (t.completedAt ? [dateKeyInZone(t.completedAt, timeZone)] : [])),
      goals: goals.map((g) => ({ date: toDateKey(g.date), completed: g.completed })),
    },
    today,
  );
}
