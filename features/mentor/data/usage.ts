import "server-only";
import { getDb } from "@/lib/server/db";
import { DAILY_OUTPUT_TOKENS, DAILY_REQUESTS, usageDay } from "../lib/mentor";
import type { Usage } from "./claude";

/**
 * The daily limit. Counted BEFORE calling Claude, in one conditional UPDATE,
 * so parallel requests can't slip past it. Not linked to conversations:
 * deleting those gives nothing back.
 */
export async function reserveRequest(userId: string): Promise<{ date: Date } | null> {
  const date = usageDay(new Date());
  const db = getDb();
  await db.mentorUsage.createMany({ data: { userId, date }, skipDuplicates: true });
  const { count } = await db.mentorUsage.updateMany({
    where: { userId, date, requests: { lt: DAILY_REQUESTS }, outputTokens: { lt: DAILY_OUTPUT_TOKENS } },
    data: { requests: { increment: 1 } },
  });
  return count === 1 ? { date } : null;
}

export async function recordUsage(userId: string, date: Date, usage: Usage): Promise<void> {
  await getDb().mentorUsage.updateMany({
    where: { userId, date },
    data: { inputTokens: { increment: usage.inputTokens }, outputTokens: { increment: usage.outputTokens } },
  });
}

export async function getRemainingRequests(userId: string): Promise<number> {
  const row = await getDb().mentorUsage.findUnique({ where: { userId_date: { userId, date: usageDay(new Date()) } } });
  if (!row) return DAILY_REQUESTS;
  return row.outputTokens >= DAILY_OUTPUT_TOKENS ? 0 : Math.max(0, DAILY_REQUESTS - row.requests);
}
