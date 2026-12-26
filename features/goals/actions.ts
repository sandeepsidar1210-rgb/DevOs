"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { getCurrentUserId } from "@/lib/server/current-user";
import * as service from "./service";

export async function createGoalAction(raw: unknown): Promise<ActionResult> {
  const result = await service.createGoal(await getCurrentUserId(), raw);
  if (result.ok) refresh();
  return result;
}

export async function updateGoalAction(id: unknown, raw: unknown): Promise<ActionResult> {
  const result = await service.updateGoal(await getCurrentUserId(), id, raw);
  if (result.ok) refresh();
  return result;
}

export async function deleteGoalAction(id: unknown): Promise<ActionResult> {
  const result = await service.deleteGoal(await getCurrentUserId(), id);
  if (result.ok) refresh();
  return result;
}

export async function setGoalCompletedAction(id: unknown, completed: unknown): Promise<ActionResult> {
  const result = await service.setGoalCompleted(await getCurrentUserId(), id, completed);
  if (result.ok) refresh();
  return result;
}

export async function reorderGoalsAction(raw: unknown): Promise<ActionResult> {
  const result = await service.reorderGoals(await getCurrentUserId(), raw);
  if (result.ok) refresh();
  return result;
}

export async function carryOverGoalsAction(raw: unknown): Promise<ActionResult> {
  const result = await service.carryOverGoals(await getCurrentUserId(), raw);
  if (result.ok) refresh();
  return result;
}
