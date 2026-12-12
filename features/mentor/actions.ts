"use server";

import { refresh } from "next/cache";
import { fromDateKey } from "@/lib/dates";
import { isId } from "@/lib/validation/fields";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { weekStart } from "@/features/reports/lib/aggregate";
import { askClaude, isMentorConfigured, MentorError } from "./data/claude";
import { getMentorSummary } from "./data/summary";
import { recordUsage, reserveRequest } from "./data/usage";
import { INSIGHT_PROMPT } from "./lib/mentor";

/** Write (or rewrite) this week's insight. Counts towards the daily limit. */
export async function generateInsightAction(): Promise<ActionResult> {
  const userId = await getCurrentUserId();
  if (!isMentorConfigured()) return { ok: false, message: "The mentor isn't set up yet." };
  try {
    const limit = await consumeRateLimit("mentor", userId);
    if (!limit.allowed) return { ok: false, message: rateLimitedMessage(limit.retryAfter) };
    const [{ today }, summary] = await Promise.all([getUserToday(userId), getMentorSummary(userId)]);
    const reserved = await reserveRequest(userId);
    if (!reserved) return { ok: false, message: "You've reached today's AI limit. It resets at midnight UTC." };
    const body = await askClaude({ system: INSIGHT_PROMPT, messages: [{ role: "user", content: `My DevOS summary:\n${summary}` }], effort: "medium" }, (usage) =>
      recordUsage(userId, reserved.date, usage),
    );
    const key = { userId, weekStart: fromDateKey(weekStart(today)) };
    await getDb().insight.upsert({ where: { userId_weekStart: key }, create: { ...key, body }, update: { body } });
  } catch (error) {
    if (error instanceof MentorError) return { ok: false, message: error.userMessage };
    return unexpected(error, "generateInsight");
  }
  refresh();
  return { ok: true };
}

/** Delete a conversation and its messages for good. Today's usage count stays. */
export async function deleteConversationAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    const { count } = await getDb().mentorConversation.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteConversation");
  }
  refresh();
  return { ok: true };
}
