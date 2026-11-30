"use server";

import { refresh } from "next/cache";
import { Prisma } from "@/lib/generated/prisma/client";
import { fromDateKey } from "@/lib/dates";
import { isString } from "@/lib/guards";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { invalidInput, isUniqueViolation, isWriteConflict, notFound, unexpected, writeConflict, type ActionResult } from "@/lib/server/action-result";
import { attemptOutcomeMap, difficultyMap, platformMap } from "./data/mappers";
import { problemSlug } from "./lib/urls";
import { attemptSchema, DSA_LIMITS, isLoggableDate, logProblemSchema, parseProblemDetails } from "./lib/validation";

/**
 * DSA logging (M5 checkpoint 5b). Every action:
 *  1. validates untrusted input with Zod (the form uses the same schemas),
 *  2. takes the user id from the session only, never from the client,
 *  3. scopes every read and write by that user id, so another user's ids are
 *     simply "not found" (and the composite FK on attempts refuses an attempt
 *     on another user's problem at the database level),
 *  4. never updates or deletes shared catalog rows (insert-if-missing only),
 *  5. calls `refresh()` so the page re-renders with fresh data.
 * Caps and "log the same problem twice at once" are decided inside
 * SERIALIZABLE transactions; a request that loses such a race is retried, so
 * it adds its attempt to the problem the other request just created.
 */

const serializable = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } as const;

type Refusal = { ok: false; message?: string; fieldErrors?: Record<string, string> };
/** Thrown inside a transaction to abort it and return this result instead. */
class Refuse extends Error {
  constructor(readonly result: Refusal) {
    super("refused");
  }
}

const attemptCap = { ok: false, message: `You can log up to ${DSA_LIMITS.attemptsPerDay} attempts per day.` } as const;
const problemCap = { ok: false, message: `You can track up to ${DSA_LIMITS.problemsPerUser} problems.` } as const;
const futureDate = { ok: false, fieldErrors: { date: "Pick today or an earlier day." } } as const;

const MAX_TRIES = 5;
/** Short randomised backoff so racing transactions spread out instead of colliding again. */
const backoff = (attempt: number) => new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 60));

/** Run `work` in a serializable transaction, retrying races; map refusals and errors to results. */
async function guarded(context: string, work: (tx: Prisma.TransactionClient) => Promise<void>): Promise<ActionResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      await getDb().$transaction(work, serializable);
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

async function assertAttemptRoom(tx: Prisma.TransactionClient, userId: string, date: string, exceptId?: string) {
  const count = await tx.dsaAttempt.count({ where: { userId, solvedAt: fromDateKey(date), NOT: exceptId ? { id: exceptId } : undefined } });
  if (count >= DSA_LIMITS.attemptsPerDay) throw new Refuse(attemptCap);
}

async function isLoggableForUser(userId: string, date: string): Promise<boolean> {
  const { today } = await getUserToday(userId);
  return isLoggableDate(date, today);
}

/**
 * Log a problem: find or add the catalog row (identity), find or create the
 * user's own copy, then add the attempt. If the user already tracks this
 * problem, its details are left as they are and only the attempt is added.
 */
export async function logProblemAction(raw: unknown): Promise<ActionResult> {
  const parsed = logProblemSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const platform = platformMap.toDb(input.platform);
  const slug = problemSlug(input.title, input.urlSlug);
  if (!slug) return { ok: false, fieldErrors: { title: "Use a title with letters or digits." } };

  const result = await guarded("logProblem", async (tx) => {
    // Shared catalog: insert if missing, never update (ON CONFLICT DO NOTHING).
    await tx.dsaProblem.createMany({
      data: [{ platform, slug, title: input.title, difficulty: difficultyMap.toDb(input.difficulty), topics: input.topics }],
      skipDuplicates: true,
    });
    const problem = await tx.dsaProblem.findUniqueOrThrow({ where: { platform_slug: { platform, slug } }, select: { id: true } });

    let userProblem = await tx.dsaUserProblem.findUnique({ where: { userId_problemId: { userId, problemId: problem.id } }, select: { id: true } });
    if (!userProblem) {
      if ((await tx.dsaUserProblem.count({ where: { userId } })) >= DSA_LIMITS.problemsPerUser) throw new Refuse(problemCap);
      userProblem = await tx.dsaUserProblem.create({
        data: { userId, problemId: problem.id, title: input.title, difficulty: difficultyMap.toDb(input.difficulty), topics: input.topics, url: input.url },
        select: { id: true },
      });
    }

    await assertAttemptRoom(tx, userId, input.date);
    await tx.dsaAttempt.create({
      data: {
        userId,
        problemId: problem.id,
        userProblemId: userProblem.id,
        outcome: attemptOutcomeMap.toDb(input.outcome),
        solvedAt: fromDateKey(input.date),
        timeMinutes: input.timeMinutes,
      },
    });
  });
  if (result.ok) refresh();
  return result;
}

/** Edit the user's own details of a problem. The platform (identity) can't change; the catalog is untouched. */
export async function updateProblemAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  const existing = await db.dsaUserProblem.findFirst({ where: { id, userId }, select: { problem: { select: { platform: true } } } });
  if (!existing) return notFound;
  const parsed = parseProblemDetails(raw, platformMap.toUi(existing.problem.platform));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { title, difficulty, topics, url } = parsed.data;

  try {
    const { count } = await db.dsaUserProblem.updateMany({ where: { id, userId }, data: { title, difficulty: difficultyMap.toDb(difficulty), topics, url } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "updateProblem");
  }
  refresh();
  return { ok: true };
}

/** Flip the Revisit flag of one of the user's problems. */
export async function toggleRevisitAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  const problem = await db.dsaUserProblem.findFirst({ where: { id, userId }, select: { revisit: true } });
  if (!problem) return notFound;
  try {
    const { count } = await db.dsaUserProblem.updateMany({ where: { id, userId }, data: { revisit: !problem.revisit } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "toggleRevisit");
  }
  refresh();
  return { ok: true };
}

/** Delete one of the user's problems and all its attempts. The shared catalog row stays. */
export async function deleteProblemAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    // deleteMany + userId = only ever your own; attempts cascade (composite FK).
    const { count } = await getDb().dsaUserProblem.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteProblem");
  }
  refresh();
  return { ok: true };
}

/** Add another attempt to one of the user's problems. */
export async function addAttemptAction(userProblemId: unknown, raw: unknown): Promise<ActionResult> {
  if (!isString(userProblemId)) return invalidInput;
  const parsed = attemptSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await guarded("addAttempt", async (tx) => {
    const problem = await tx.dsaUserProblem.findFirst({ where: { id: userProblemId, userId }, select: { problemId: true } });
    if (!problem) throw new Refuse(notFound);
    await assertAttemptRoom(tx, userId, input.date);
    await tx.dsaAttempt.create({
      data: {
        userId,
        problemId: problem.problemId,
        userProblemId,
        outcome: attemptOutcomeMap.toDb(input.outcome),
        solvedAt: fromDateKey(input.date),
        timeMinutes: input.timeMinutes,
      },
    });
  });
  if (result.ok) refresh();
  return result;
}

/** Edit one of the user's attempts (date, time, outcome). */
export async function updateAttemptAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const parsed = attemptSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await guarded("updateAttempt", async (tx) => {
    const existing = await tx.dsaAttempt.findFirst({ where: { id, userId }, select: { id: true } });
    if (!existing) throw new Refuse(notFound);
    await assertAttemptRoom(tx, userId, input.date, id);
    await tx.dsaAttempt.updateMany({
      where: { id, userId },
      data: { outcome: attemptOutcomeMap.toDb(input.outcome), solvedAt: fromDateKey(input.date), timeMinutes: input.timeMinutes },
    });
  });
  if (result.ok) refresh();
  return result;
}

/**
 * Delete one attempt. A problem always keeps at least one attempt: deleting
 * the last one is refused (delete the problem instead). Serializable, so two
 * simultaneous deletes can't remove the last two attempts together.
 */
export async function deleteAttemptAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();

  const result = await guarded("deleteAttempt", async (tx) => {
    const attempt = await tx.dsaAttempt.findFirst({ where: { id, userId }, select: { userProblemId: true } });
    if (!attempt) throw new Refuse(notFound);
    const remaining = await tx.dsaAttempt.count({ where: { userId, userProblemId: attempt.userProblemId } });
    if (remaining <= 1) throw new Refuse({ ok: false, message: "This is the problem's only attempt. Delete the problem instead." });
    await tx.dsaAttempt.deleteMany({ where: { id, userId } });
  });
  if (result.ok) refresh();
  return result;
}
