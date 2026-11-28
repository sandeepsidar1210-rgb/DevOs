import "server-only";
import { addDays, fromDateKey, toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { goalCategoryMap } from "@/features/dashboard/data/mappers";
import type { DailyGoal } from "@/features/dashboard/types";
import { planCarryOver } from "../lib/goals";

export interface GoalPlan {
  /** The day shown (YYYY-MM-DD). */
  date: string;
  /** The day before it, where carry-over copies from. */
  previousDate: string;
  goals: DailyGoal[];
  /** How many of the previous day's unfinished goals carry-over would copy right now. */
  carryOverCount: number;
}

/** The user's goals for `date` (in their order) and what carry-over would add. */
export async function getGoalPlan(userId: string, date: string): Promise<GoalPlan> {
  const previousDate = addDays(date, -1);
  const rows = await getDb().goal.findMany({
    where: { userId, date: { in: [fromDateKey(previousDate), fromDateKey(date)] } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, category: true, completed: true, date: true },
  });

  const toGoal = (g: (typeof rows)[number]): DailyGoal => ({ id: g.id, title: g.title, category: goalCategoryMap.toUi(g.category), completed: g.completed });
  const goals = rows.filter((g) => toDateKey(g.date) === date).map(toGoal);
  const previous = rows.filter((g) => toDateKey(g.date) === previousDate).map(toGoal);

  return { date, previousDate, goals, carryOverCount: planCarryOver(previous, goals).length };
}
