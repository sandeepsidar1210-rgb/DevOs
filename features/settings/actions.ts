"use server";

import { refresh } from "next/cache";
import { preferencesFormSchema, toPreferences } from "@/lib/settings/preferences";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { unexpected, type ActionResult } from "@/lib/server/action-result";

/**
 * Save the signed-in user's time zone and weekly targets.
 * The input is untrusted: Zod checks its shape and ranges (the same rules the
 * form uses, mirrored by CHECK constraints in the database). The row is keyed
 * by the session's user id, so a user can only ever write their own settings.
 */
export async function savePreferencesAction(raw: unknown): Promise<ActionResult> {
  const parsed = preferencesFormSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const data = toPreferences(parsed.data);

  try {
    await getDb().userSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  } catch (error) {
    return unexpected(error, "savePreferences");
  }
  refresh();
  return { ok: true };
}
