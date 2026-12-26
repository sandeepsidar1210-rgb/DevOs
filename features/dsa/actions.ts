"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { getCurrentUserId } from "@/lib/server/current-user";
import * as service from "./service";

export async function logProblemAction(raw: unknown): Promise<ActionResult> {
  const result = await service.logProblem(await getCurrentUserId(), raw);
  if (result.ok) refresh();
  return result;
}

export async function updateProblemAction(id: unknown, raw: unknown): Promise<ActionResult> {
  const result = await service.updateProblem(await getCurrentUserId(), id, raw);
  if (result.ok) refresh();
  return result;
}

export async function setRevisitAction(id: unknown, revisit: unknown): Promise<ActionResult> {
  const result = await service.setRevisit(await getCurrentUserId(), id, revisit);
  if (result.ok) refresh();
  return result;
}

export async function deleteProblemAction(id: unknown): Promise<ActionResult> {
  const result = await service.deleteProblem(await getCurrentUserId(), id);
  if (result.ok) refresh();
  return result;
}

export async function addAttemptAction(userProblemId: unknown, raw: unknown): Promise<ActionResult> {
  const result = await service.addAttempt(await getCurrentUserId(), userProblemId, raw);
  if (result.ok) refresh();
  return result;
}

export async function updateAttemptAction(id: unknown, raw: unknown): Promise<ActionResult> {
  const result = await service.updateAttempt(await getCurrentUserId(), id, raw);
  if (result.ok) refresh();
  return result;
}

export async function deleteAttemptAction(id: unknown): Promise<ActionResult> {
  const result = await service.deleteAttempt(await getCurrentUserId(), id);
  if (result.ok) refresh();
  return result;
}
