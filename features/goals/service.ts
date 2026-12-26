import "server-only";

import { staleEdit, rejectDuplicate } from "@/lib/server/daily-write";
import { addDays, fromDateKey, toDateKey } from "@/lib/dates";
import { isString } from "@/lib/guards";
import { fieldErrors } from "@/lib/validation/zod";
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
 * Shared by authenticated web and API handlers. Each operation:
 *  1. validates its untrusted input with Zod (same schemas as the form),
 *  2. receives the session user id from its caller,
 *  3. scopes every read and write by that user id, so another user's goal
 *     id simply isn't found,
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

export async function createGoal(userId: string, raw: unknown, createId?: string): Promise<ActionResult> {
  const parsed = goalInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { title, category, date } = parsed.data;
  if (!(await inPlanningWindow(userId, date))) return outsideWindow;
  const day = fromDateKey(date);

  const result = await runSerializable("createGoal", async (tx) => {
    if (createId) rejectDuplicate(await tx.goal.findFirst({ where: { id: createId, userId }, select: { id: true } }));
    const { _count, _max } = await tx.goal.aggregate({ where: { userId, date: day }, _count: true, _max: { position: true } });
    if (_count >= MAX_GOALS_PER_DAY) throw new Refuse(capReached);
    await tx.goal.create({
      data: { id: createId, userId, title, category: goalCategoryMap.toDb(category), date: day, position: (_max.position ?? -1) + 1 },
    });
  });
  return result;
}

export async function updateGoal(userId: string, id: unknown, raw: unknown, before?: Pick<import("./lib/goals").GoalInput, "title" | "category">): Promise<ActionResult> {
  const parsed = goalUpdateSchema.safeParse(raw);
  if (!isString(id)) return invalidInput;
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };

  try {
    const { count } = await getDb().goal.updateMany({
      where: { id, userId, ...(before && { title: before.title, category: goalCategoryMap.toDb(before.category) }) },
      data: { title: parsed.data.title, category: goalCategoryMap.toDb(parsed.data.category) },
    });
    if (count === 0) return before && await getDb().goal.count({ where: { id, userId } }) ? staleEdit : notFound;
  } catch (error) {
    return unexpected(error, "updateGoal");
  }
  return { ok: true };
}

export async function deleteGoal(userId: string, id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  try {
    // deleteMany + userId = can only ever delete your own goal.
    const { count } = await getDb().goal.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteGoal");
  }
  return { ok: true };
}

/**
 * Tick (`completed: true`) or untick a goal. The client sends the state it
 * wants, not "flip it": repeating a request is harmless, and two quick clicks
 * can't cancel each other out. Only a goal not already in that state changes,
 * so a repeated tick keeps the original `completedAt`.
 */
export async function setGoalCompleted(userId: string, id: unknown, completed: unknown): Promise<ActionResult> {
  if (!isString(id) || typeof completed !== "boolean") return invalidInput;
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
  return { ok: true };
}

/**
 * Save a new order for one day. `ids` must be EXACTLY the user's goals on
 * that day (see `planReorder`); anything else is refused as a whole.
 */
export async function reorderGoals(userId: string, raw: unknown): Promise<ActionResult> {
  const parsed = reorderInputSchema.safeParse(raw);
  if (!parsed.success) return invalidInput;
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
  return { ok: true };
}

/**
 * Copy the previous day's UNFINISHED goals to `date` as new goals. The
 * originals stay on their day as history. Running it again copies nothing
 * new (titles already present are skipped), and the daily cap applies.
 */
export async function carryOverGoals(userId: string, raw: unknown): Promise<ActionResult> {
  const parsed = carryOverInputSchema.safeParse(raw);
  if (!parsed.success) return invalidInput;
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
  return result;
}
