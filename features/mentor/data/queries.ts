import "server-only";
import { getDb } from "@/lib/server/db";
import { fromDateKey } from "@/lib/dates";
import { MAX_CONVERSATIONS, type ChatMessage } from "../lib/mentor";

export async function getConversations(userId: string): Promise<{ id: string; title: string }[]> {
  return getDb().mentorConversation.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: MAX_CONVERSATIONS, select: { id: true, title: true } });
}

/** One of the user's own conversations, oldest message first; null if it isn't theirs. */
export async function getConversation(userId: string, id: string): Promise<{ id: string; messages: ChatMessage[] } | null> {
  const row = await getDb().mentorConversation.findFirst({
    where: { id, userId },
    select: { id: true, messages: { orderBy: { createdAt: "asc" }, select: { role: true, content: true } } },
  });
  return row && { id: row.id, messages: row.messages.map((m) => ({ role: m.role === "USER" ? "user" : "assistant", content: m.content })) };
}

export async function getInsight(userId: string, weekStart: string): Promise<string | null> {
  const row = await getDb().insight.findUnique({ where: { userId_weekStart: { userId, weekStart: fromDateKey(weekStart) } }, select: { body: true } });
  return row?.body ?? null;
}
