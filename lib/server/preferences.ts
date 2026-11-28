import "server-only";
import { cache } from "react";
import { todayKey } from "@/lib/dates";
import { resolvePreferences, type Preferences } from "@/lib/settings/preferences";
import { getDb } from "./db";

/**
 * The user's effective preferences (time zone + weekly targets).
 * No `user_settings` row yet → defaults (UTC, the pre-M5 targets).
 * `cache()` dedupes the lookup within one request.
 */
export const getPreferences = cache(async (userId: string): Promise<Preferences> => {
  const row = await getDb().userSettings.findUnique({
    where: { userId },
    select: { timeZone: true, targetCodingMinutes: true, targetDsaProblems: true, targetTasksShipped: true, targetLearningSessions: true },
  });
  return resolvePreferences(row);
});

/** "Today" for this user, in their time zone. */
export async function getUserToday(userId: string): Promise<{ today: string; timeZone: string }> {
  const { timeZone } = await getPreferences(userId);
  return { today: todayKey(timeZone), timeZone };
}
