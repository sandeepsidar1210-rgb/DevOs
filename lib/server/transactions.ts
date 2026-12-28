import "server-only";
import { Prisma } from "@/lib/generated/prisma/client";
import { getDb } from "./db";
import { isUniqueViolation, isWriteConflict, unexpected, writeConflict, type ActionResult } from "./action-result";

/**
 * Serializable transactions for Server Actions that check a rule before
 * writing (caps, "doesn't exist yet", "isn't the last one"). Postgres aborts
 * one of two racing transactions; we retry it, so it re-checks against the
 * winner's data.
 *
 * Timeouts: each transaction makes several round-trips to a remote database
 * (≈2 s measured on Neon), so Prisma's defaults (wait 2 s, run 5 s) are too
 * tight once retries or load are involved.
 */
const OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  maxWait: 5_000,
  timeout: 15_000,
} as const;

const MAX_TRIES = 5;

/** Short randomised backoff so racing transactions spread out instead of colliding again. */
const backoff = (attempt: number) => new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 60));

type Refusal = { ok: false; message?: string; fieldErrors?: Record<string, string> };

/** Throw inside a transaction to abort it and return `result` instead (e.g. a cap was reached). */
export class Refuse extends Error {
  constructor(readonly result: Refusal) {
    super("refused");
  }
}

/**
 * Run `work` in a serializable transaction. Races are retried (up to 5 tries);
 * `Refuse` becomes its result; anything else is logged and reported generically.
 */
export async function runSerializable(
  context: string,
  work: (tx: Prisma.TransactionClient) => Promise<void>,
  timeout: number = OPTIONS.timeout,
): Promise<ActionResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      await getDb().$transaction(work, { ...OPTIONS, timeout });
      return { ok: true };
    } catch (error) {
      if (error instanceof Refuse) return error.result;
      const race = isWriteConflict(error) || isUniqueViolation(error);
      if (!race) return unexpected(error, context);
      if (attempt >= MAX_TRIES) return writeConflict;
      await backoff(attempt);
    }
  }
}
