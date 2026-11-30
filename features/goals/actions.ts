"use server";

import { refresh } from "next/cache";
import { addDays, fromDateKey, toDateKey } from "@/lib/dates";
import { isString } from "@/lib/guards";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { goalCategoryMap } from "@/features/dashboard/data/mappers";
import {
  carryOverInputSchema,
  goalInputSchema,
  goalUpdateSchema,
  isPlannableDate,
  MAX_GOALS_PER_DAY,
  planCarryOver,
  planReorder,
  reorderInputSchema,
} from "./lib/goals";

/**
 * Goal mutations (M5 checkpoint 5a). Every action:
 *  1. validates its untrusted input with Zod (same schemas as the form),
 *  2. takes the user id from the session only, never from the client,
 *  3. scopes every read and write by that user id, so another user's goal
 *     id simply isn't found,
 *  4. calls `refresh()` so the page re-renders with fresh data.
 * Create and carry-over check the daily cap inside a SERIALIZABLE transaction
 * (lib/server/transactions.ts), so two requests racing each other (e.g. a
 * double-click) can't exceed it or duplicate goals: Postgres aborts one, which
 * is retried and re-checks against the other's result.
 */
const capReached = { ok: false, message: `You can plan up to ${MAX_GOALS_PER_DAY} goals per day.` } as const;
const outsideWindow = { ok: false, fieldErrors: { date: "Pick a day within a year of today." } } as const;

/** Is `date` plannable for this user (their time zone decides "today")? */
async function inPlanningWindow(userId: string, date: string): Promise<boolean> {
  const { today } = await getUserToday(userId);
  return isPlannableDate(date, today);
}

export async function createGoalAction(raw: unknown): Promise<ActionResult> {
  const parsed = goalInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const { title, category, date } = parsed.data;
  if (!(await inPlanningWindow(userId, date))) return outsideWindow;
  const day = fromDateKey(date);

  const result = await runSerializable("createGoal", async (tx) => {
    const { _count, _max } = await tx.goal.aggregate({ where: { userId, date: day }, _count: true, _max: { position: true } });
    if (_count >= MAX_GOALS_PER_DAY) throw new Refuse(capReached);
    await tx.goal.create({
      data: { userId, title, category: goalCategoryMap.toDb(category), date: day, position: (_max.position ?? -1) + 1 },
    });
  });
  if (result.ok) refresh();
  return result;
}

export async function updateGoalAction(id: unknown, raw: unknown): Promise<ActionResult> {
  const parsed = goalUpdateSchema.safeParse(raw);
  if (!isString(id)) return invalidInput;
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();

  try {
    const { count } = await getDb().goal.updateMany({
      where: { id, userId },
      data: { title: parsed.data.title, category: goalCategoryMap.toDb(parsed.data.category) },
    });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "updateGoal");
  }
  refresh();
  return { ok: true };
}

export async function deleteGoalAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    // deleteMany + userId = can only ever delete your own goal.
    const { count } = await getDb().goal.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteGoal");
  }
  refresh();
  return { ok: true };
}

/**
 * Tick (`completed: true`) or untick a goal. The client sends the state it
 * wants, not "flip it": repeating a request is harmless, and two quick clicks
 * can't cancel each other out. Only a goal not already in that state changes,
 * so a repeated tick keeps the original `completedAt`.
 */
export async function setGoalCompletedAction(id: unknown, completed: unknown): Promise<ActionResult> {
  if (!isString(id) || typeof completed !== "boolean") return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  try {
    const { count } = await db.goal.updateMany({
      where: { id, userId, completed: !completed },
      data: { completed, completedAt: completed ? new Date() : null },
    });
    if (count === 0 && (await db.goal.count({ where: { id, userId } })) === 0) return notFound;
  } catch (error) {
    return unexpected(error, "setGoalCompleted");
  }
  refresh();
  return { ok: true };
}

/**
 * Save a new order for one day. `ids` must be EXACTLY the user's goals on
 * that day (see `planReorder`); anything else is refused as a whole.
 */
export async function reorderGoalsAction(raw: unknown): Promise<ActionResult> {
  const parsed = reorderInputSchema.safeParse(raw);
  if (!parsed.success) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();
  const { date, ids } = parsed.data;

  const current = await db.goal.findMany({ where: { userId, date: fromDateKey(date) }, select: { id: true } });
  const plan = planReorder(
    current.map((g) => g.id),
    ids,
  );
  if (!plan) return { ok: false, message: "Your goals changed in the meantime. Reload and try again." };

  try {
    await db.$transaction(plan.map(({ id, position }) => db.goal.updateMany({ where: { id, userId }, data: { position } })));
  } catch (error) {
    return unexpected(error, "reorderGoals");
  }
  refresh();
  return { ok: true };
}

/**
 * Copy the previous day's UNFINISHED goals to `date` as new goals. The
 * originals stay on their day as history. Running it again copies nothing
 * new (titles already present are skipped), and the daily cap applies.
 */
export async function carryOverGoalsAction(raw: unknown): Promise<ActionResult> {
  const parsed = carryOverInputSchema.safeParse(raw);
  if (!parsed.success) return invalidInput;
  const userId = await getCurrentUserId();
  const { date } = parsed.data;
  if (!(await inPlanningWindow(userId, date))) return outsideWindow;
  const day = fromDateKey(date);
  const previousDay = fromDateKey(addDays(date, -1));

  const result = await runSerializable("carryOverGoals", async (tx) => {
    const rows = await tx.goal.findMany({
      where: { userId, date: { in: [previousDay, day] } },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { title: true, category: true, completed: true, date: true, position: true },
    });
    const target = rows.filter((g) => toDateKey(g.date) === date);
    const source = rows
      .filter((g) => toDateKey(g.date) !== date)
      .map((g) => ({ title: g.title, category: goalCategoryMap.toUi(g.category), completed: g.completed }));
    const copies = planCarryOver(source, target);
    if (copies.length === 0) return;

    const start = target.reduce((max, g) => Math.max(max, g.position), -1) + 1;
    await tx.goal.createMany({
      data: copies.map((g, i) => ({ userId, title: g.title, category: goalCategoryMap.toDb(g.category), date: day, position: start + i })),
    });
  });
  if (result.ok) refresh();
  return result;
}
