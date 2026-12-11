"use server";

import { refresh } from "next/cache";
import type { Prisma } from "@/lib/generated/prisma/client";
import { fromDateKey } from "@/lib/dates";
import { isString } from "@/lib/guards";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { activityCategoryMap } from "@/features/dashboard/data/mappers";
import { ACTIVITY_LIMITS, activityInputSchema, checkDayRoom, isLoggableActivityDate, type ActivityInput } from "./lib/activity";

/**
 * Coding-time logging (M5 checkpoint 5c). Every action:
 *  1. validates untrusted input with Zod (the form uses the same schema);
 *     unknown keys such as `userId` or `source` are dropped,
 *  2. takes the user id from the session only, never from the client,
 *  3. scopes every read and write by that user id, so another user's entry
 *     is simply "not found",
 *  4. only creates, edits or deletes MANUAL entries (GitHub-synced time, M7,
 *     is read-only),
 *  5. calls `refresh()` so the page re-renders with fresh data.
 *
 * The database doesn't scope `activity_logs.projectId` by user (plain FK, see
 * docs/milestones/05c-plan.md decision 1), so the linked project's ownership
 * is checked HERE, in the same transaction as the write.
 *
 * The daily caps (entries, total minutes) are checked inside SERIALIZABLE
 * transactions (lib/server/transactions.ts): of two racing requests, Postgres
 * aborts one, which is retried and re-checks against the other's result.
 */

const futureDate = { ok: false, fieldErrors: { date: "Pick today or an earlier day." } } as const;
const notYourProject = { ok: false, fieldErrors: { projectId: "Pick one of your projects." } } as const;
const readOnly = { ok: false, message: "Time synced from GitHub can't be edited or deleted here." } as const;

async function isLoggableForUser(userId: string, date: string): Promise<boolean> {
  const { today } = await getUserToday(userId);
  return isLoggableActivityDate(date, today);
}

/** Refuse unless `projectId` is null or one of the user's own projects. */
async function assertOwnProject(tx: Prisma.TransactionClient, userId: string, projectId: string | null) {
  if (projectId === null) return;
  const project = await tx.project.findFirst({ where: { id: projectId, userId }, select: { id: true } });
  if (!project) throw new Refuse(notYourProject);
}

/**
 * Refuse unless one more entry of `minutes` fits on `date`. `exceptId` leaves
 * out the entry being edited, so its old minutes aren't counted twice.
 * Counts every entry of the day (MANUAL and GitHub): the caps are about the day.
 */
async function assertDayRoom(tx: Prisma.TransactionClient, userId: string, date: string, minutes: number, exceptId?: string) {
  const { _count, _sum } = await tx.activityLog.aggregate({
    where: { userId, date: fromDateKey(date), NOT: exceptId ? { id: exceptId } : undefined },
    _count: true,
    _sum: { minutes: true },
  });
  const room = checkDayRoom(date, { entries: _count, minutes: _sum.minutes ?? 0 }, minutes);
  if (!room.ok) throw new Refuse(room.field ? { ok: false, message: room.message, fieldErrors: { [room.field]: room.message } } : { ok: false, message: room.message });
}

function toRow(input: ActivityInput) {
  return {
    date: fromDateKey(input.date),
    category: activityCategoryMap.toDb(input.category),
    minutes: input.minutes,
    note: input.note,
    projectId: input.projectId,
  };
}

/** Log time on a day (today or earlier in the user's time zone). */
export async function logActivityAction(raw: unknown): Promise<ActionResult> {
  const parsed = activityInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await runSerializable("logActivity", async (tx) => {
    await assertOwnProject(tx, userId, input.projectId);
    await assertDayRoom(tx, userId, input.date, input.minutes);
    await tx.activityLog.create({ data: { userId, source: "MANUAL", ...toRow(input) } });
  });
  if (result.ok) refresh();
  return result;
}

/**
 * Edit one of the user's MANUAL entries: any field, including moving it to
 * another day (the caps are checked on the target day). Every field is
 * replaced, so a missing note/project means "none".
 */
export async function updateActivityAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (!isString(id) || id.length > ACTIVITY_LIMITS.idMax) return invalidInput;
  const parsed = activityInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await runSerializable("updateActivity", async (tx) => {
    const existing = await tx.activityLog.findFirst({ where: { id, userId }, select: { source: true } });
    if (!existing) throw new Refuse(notFound);
    if (existing.source !== "MANUAL") throw new Refuse(readOnly);
    await assertOwnProject(tx, userId, input.projectId);
    await assertDayRoom(tx, userId, input.date, input.minutes, id);
    const { count } = await tx.activityLog.updateMany({ where: { id, userId, source: "MANUAL" }, data: toRow(input) });
    if (count === 0) throw new Refuse(notFound);
  });
  if (result.ok) refresh();
  return result;
}

/** Delete one of the user's MANUAL entries. */
export async function deleteActivityAction(id: unknown): Promise<ActionResult> {
  if (!isString(id) || id.length > ACTIVITY_LIMITS.idMax) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();
  try {
    // deleteMany + userId + MANUAL = only ever your own, manually logged entry.
    const { count } = await db.activityLog.deleteMany({ where: { id, userId, source: "MANUAL" } });
    if (count === 0) return (await db.activityLog.count({ where: { id, userId } })) > 0 ? readOnly : notFound;
  } catch (error) {
    return unexpected(error, "deleteActivity");
  }
  refresh();
  return { ok: true };
}
