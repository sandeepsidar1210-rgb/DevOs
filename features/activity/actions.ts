"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { getCurrentUserId } from "@/lib/server/current-user";
import * as service from "./service";

export async function logActivityAction(raw: unknown): Promise<ActionResult> {
  const result = await service.logActivity(await getCurrentUserId(), raw);
  if (result.ok) refresh();
  return result;
}

export async function updateActivityAction(id: unknown, raw: unknown): Promise<ActionResult> {
  const result = await service.updateActivity(await getCurrentUserId(), id, raw);
  if (result.ok) refresh();
  return result;
}

export async function deleteActivityAction(id: unknown): Promise<ActionResult> {
  const result = await service.deleteActivity(await getCurrentUserId(), id);
  if (result.ok) refresh();
  return result;
}
