import "server-only";
import { RATE_RULES, rateKey, type RateRuleName } from "@/lib/security/rate-limit-rules";
import { getDb } from "./db";

export interface RateDecision {
  allowed: boolean;
  /** Seconds until the window resets; 0 when allowed. */
  retryAfter: number;
}

/**
 * Count one request against a shared, fixed-window limit.
 *
 * One atomic upsert per call: Postgres serialises concurrent requests for the
 * same key on its unique index, so parallel requests (on any server instance)
 * can't slip past the limit. A request that is refused isn't counted, so
 * hammering a closed window doesn't extend it.
 */
export async function consumeRateLimit(rule: RateRuleName, subject: string, now = Date.now()): Promise<RateDecision> {
  const { max, windowSeconds } = RATE_RULES[rule];
  const key = rateKey(rule, subject);
  const windowStart = BigInt(now - windowSeconds * 1000);
  const id = crypto.randomUUID();
  // `lastRequest` holds the window's START here (fixed window). Better Auth's
  // rows use the same column for its own sliding scheme; keys never overlap.
  const rows = await getDb().$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "rate_limits" ("id", "key", "count", "lastRequest")
    VALUES (${id}, ${key}, 1, ${BigInt(now)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limits"."lastRequest" <= ${windowStart} THEN 1 ELSE "rate_limits"."count" + 1 END,
      "lastRequest" = CASE WHEN "rate_limits"."lastRequest" <= ${windowStart} THEN ${BigInt(now)} ELSE "rate_limits"."lastRequest" END
    WHERE "rate_limits"."lastRequest" <= ${windowStart} OR "rate_limits"."count" < ${max}
    RETURNING "count", "lastRequest"`;
  if (rows.length > 0) return { allowed: true, retryAfter: 0 };

  // Refused: the row exists, the window is open and full.
  const row = await getDb().rateLimit.findUnique({ where: { key }, select: { lastRequest: true } });
  const resetAt = Number(row?.lastRequest ?? BigInt(now)) + windowSeconds * 1000;
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((resetAt - now) / 1000)) };
}
