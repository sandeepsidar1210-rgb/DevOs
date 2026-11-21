"use server";

import { refresh } from "next/cache";
import { isString } from "@/lib/guards";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";

/** Tick or untick one of today's goals. */
export async function toggleGoalAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  const goal = await db.goal.findFirst({ where: { id, userId }, select: { completed: true } });
  if (!goal) return notFound;

  try {
    const completed = !goal.completed;
    await db.goal.update({ where: { id }, data: { completed, completedAt: completed ? new Date() : null } });
  } catch (error) {
    return unexpected(error, "toggleGoal");
  }
  refresh();
  return { ok: true };
}
