import "server-only";

import { staleEdit, rejectDuplicate } from "@/lib/server/daily-write";
import type { Prisma } from "@/lib/generated/prisma/client";
import { fromDateKey } from "@/lib/dates";
import { isString } from "@/lib/guards";
import { fieldErrors } from "@/lib/validation/zod";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { attemptOutcomeMap, difficultyMap, platformMap } from "./data/mappers";
import { findTrackedProblem } from "./lib/problems";
import { problemSlug } from "./lib/urls";
import { normalize } from "./repository/scan";
import { attemptSchema, DSA_LIMITS, isLoggableDate, logProblemSchema, parseProblemDetails } from "./lib/validation";

/**
 * Shared by authenticated web and API handlers. Each operation:
 *  1. validates untrusted input with Zod (the form uses the same schemas),
 *  2. receives the session user id from its caller,
 *  3. scopes every read and write by that user id, so another user's ids are
 *     simply "not found" (and the composite FK on attempts refuses an attempt
 *     on another user's problem at the database level),
 *  4. never updates or deletes shared catalog rows (insert-if-missing only),
 * Caps and "log the same problem twice at once" are decided inside
 * SERIALIZABLE transactions (lib/server/transactions.ts); a request that loses
 * such a race is retried, so it adds its attempt to the problem the other
 * request just created.
 */

const attemptCap = { ok: false, message: `You can log up to ${DSA_LIMITS.attemptsPerDay} attempts per day.` } as const;
const problemCap = { ok: false, message: `You can track up to ${DSA_LIMITS.problemsPerUser} problems.` } as const;
const futureDate = { ok: false, fieldErrors: { date: "Pick today or an earlier day." } } as const;

async function assertAttemptRoom(tx: Prisma.TransactionClient, userId: string, date: string, exceptId?: string) {
  const count = await tx.dsaAttempt.count({ where: { userId, solvedAt: fromDateKey(date), NOT: exceptId ? { id: exceptId } : undefined } });
  if (count >= DSA_LIMITS.attemptsPerDay) throw new Refuse(attemptCap);
}

async function isLoggableForUser(userId: string, date: string): Promise<boolean> {
  const { today } = await getUserToday(userId);
  return isLoggableDate(date, today);
}

/** Insert the catalog row if it's missing (never update it) and return its id. */
async function catalogId(tx: Prisma.TransactionClient, row: Prisma.DsaProblemCreateManyInput): Promise<string> {
  await tx.dsaProblem.createMany({ data: [row], skipDuplicates: true }); // ON CONFLICT DO NOTHING
  const { id } = await tx.dsaProblem.findUniqueOrThrow({ where: { platform_slug: { platform: row.platform, slug: row.slug } }, select: { id: true } });
  return id;
}

/**
 * Log a problem. If the user already tracks it (same catalog problem, or the
 * same title on the same platform; see `findTrackedProblem`), only the attempt
 * is added and its details stay as they are. Otherwise the catalog row is
 * found or added (identity) and the user's own copy is created.
 */
export async function logProblem(userId: string, raw: unknown, createId?: string): Promise<ActionResult> {
  const parsed = logProblemSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  return runSerializable("logProblem", tx => logProblemInTransaction(tx, userId, input, createId));
}

// Repository review and manual logging must share catalog matching, caps and
// writes. The caller checks the date in the user's zone before the transaction.
export async function logProblemInTransaction(
  tx: Prisma.TransactionClient, userId: string, input: import("./lib/validation").LogProblemInput,
  createId?: string, review = false,
) {
  const platform = platformMap.toDb(input.platform);
  const slug = problemSlug(input.title, input.urlSlug);
  if (!slug) throw new Refuse({ ok: false, fieldErrors: { title: "Use a title with letters or digits." } });

  if (createId) rejectDuplicate(await tx.dsaAttempt.findFirst({ where: { id: createId, userId }, select: { id: true } }));
  const mine = await tx.dsaUserProblem.findMany({
    where: { userId, problem: { platform } },
    select: { id: true, problemId: true, title: true, url: true, problem: { select: { slug: true } } },
  });
  const tracked = findTrackedProblem(
    mine.map((p) => ({ ...p, platform: input.platform, slug: p.problem.slug })),
    { platform: input.platform, title: input.title, urlSlug: input.urlSlug },
  );

  if (review && !tracked && mine.some(p =>
    normalize(p.problem.slug) === normalize(slug) || normalize(p.title) === normalize(input.title))) {
    throw new Refuse({ ok: false, message: "A similar title is already tracked. Use its exact title or skip this suggestion." });
  }
  let target: { id: string; problemId: string };
  if (tracked) {
    if (review && await tx.dsaAttempt.findFirst({
      where: { userId, userProblemId: tracked.id, outcome: { in: ["SOLVED", "SOLVED_WITH_HELP"] } },
      select: { id: true },
    })) throw new Refuse({ ok: false, message: "This problem is already solved. Skip it to preserve the existing attempt." });
    target = tracked;
  } else {
    if ((await tx.dsaUserProblem.count({ where: { userId } })) >= DSA_LIMITS.problemsPerUser) throw new Refuse(problemCap);
    const problemId = await catalogId(tx, { platform, slug, title: input.title, difficulty: difficultyMap.toDb(input.difficulty), topics: input.topics });
    target = await tx.dsaUserProblem.create({
      data: { userId, problemId, title: input.title, difficulty: difficultyMap.toDb(input.difficulty), topics: input.topics, url: input.url },
      select: { id: true, problemId: true },
    });
  }

  await assertAttemptRoom(tx, userId, input.date);
  await tx.dsaAttempt.create({
    data: {
      id: createId,
      userId,
      problemId: target.problemId,
      userProblemId: target.id,
      outcome: attemptOutcomeMap.toDb(input.outcome),
      solvedAt: fromDateKey(input.date),
      timeMinutes: input.timeMinutes,
    },
  });
}

/**
 * Edit the user's own details of a problem. The platform can't change. A link
 * to a DIFFERENT problem (its slug differs from this entry's identity) moves
 * the entry, with its attempts, to that problem's catalog row, so the link and
 * the identity always agree; refused if the user already tracks that problem.
 * Catalog rows are never edited.
 */
export async function updateProblem(userId: string, id: unknown, raw: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;

  const existing = await getDb().dsaUserProblem.findFirst({ where: { id, userId }, select: { problem: { select: { platform: true, slug: true } } } });
  if (!existing) return notFound;
  const parsed = parseProblemDetails(raw, platformMap.toUi(existing.problem.platform));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { title, difficulty, topics, url, urlSlug } = parsed.data;
  const details = { title, difficulty: difficultyMap.toDb(difficulty), topics, url };
  const moveTo = urlSlug !== null && urlSlug !== existing.problem.slug ? urlSlug : null;

  const result = await runSerializable("updateProblem", async (tx) => {
    let problemId: string | undefined;
    if (moveTo) {
      if (await tx.dsaUserProblem.findFirst({ where: { id, userId, externalProblemId: {not: null} }, select: { id: true } }))
        throw new Refuse({ok:false, fieldErrors:{ url:"This problem has linked submissions. Keep its original LeetCode URL." }});
      problemId = await catalogId(tx, { platform: existing.problem.platform, slug: moveTo, title, difficulty: details.difficulty, topics });
      const clash = await tx.dsaUserProblem.findFirst({ where: { userId, problemId, NOT: { id } }, select: { title: true } });
      if (clash) throw new Refuse({ ok: false, fieldErrors: { url: `That link is a problem you already track: “${clash.title}”.` } });
    }
    const { count } = await tx.dsaUserProblem.updateMany({ where: { id, userId }, data: { ...details, ...(problemId ? { problemId } : {}) } });
    if (count === 0) throw new Refuse(notFound);
    if (problemId) await tx.dsaAttempt.updateMany({ where: { userProblemId: id, userId }, data: { problemId } });
  });
  return result;
}

/**
 * Set (`revisit: true`) or clear the Revisit flag. The client sends the state
 * it wants, not "flip it": repeating a request is harmless and two quick
 * clicks can't cancel each other out.
 */
export async function setRevisit(userId: string, id: unknown, revisit: unknown): Promise<ActionResult> {
  if (!isString(id) || typeof revisit !== "boolean") return invalidInput;
  try {
    const { count } = await getDb().dsaUserProblem.updateMany({ where: { id, userId }, data: { revisit } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "setRevisit");
  }
  return { ok: true };
}

/** Delete one of the user's problems and all its attempts. The shared catalog row stays. */
export async function deleteProblem(userId: string, id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  try {
    // deleteMany + userId = only ever your own; attempts cascade (composite FK).
    const { count } = await getDb().dsaUserProblem.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteProblem");
  }
  return { ok: true };
}

/** Add another attempt to one of the user's problems. */
export async function addAttempt(userId: string, userProblemId: unknown, raw: unknown, createId?: string): Promise<ActionResult> {
  if (!isString(userProblemId)) return invalidInput;
  const parsed = attemptSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await runSerializable("addAttempt", async (tx) => {
    if (createId) rejectDuplicate(await tx.dsaAttempt.findFirst({ where: { id: createId, userId }, select: { id: true } }));
    const problem = await tx.dsaUserProblem.findFirst({ where: { id: userProblemId, userId }, select: { problemId: true } });
    if (!problem) throw new Refuse(notFound);
    await assertAttemptRoom(tx, userId, input.date);
    await tx.dsaAttempt.create({
      data: {
        id: createId,
        userId,
        problemId: problem.problemId,
        userProblemId,
        outcome: attemptOutcomeMap.toDb(input.outcome),
        solvedAt: fromDateKey(input.date),
        timeMinutes: input.timeMinutes,
      },
    });
  });
  return result;
}

/** Edit one of the user's attempts (date, time, outcome). */
export async function updateAttempt(userId: string, id: unknown, raw: unknown, before?: import("./lib/validation").AttemptInput): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const parsed = attemptSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (!(await isLoggableForUser(userId, input.date))) return futureDate;

  const result = await runSerializable("updateAttempt", async (tx) => {
    const existing = await tx.dsaAttempt.findFirst({ where: { id, userId }, select: { id: true, submissionId:true } });
    if (!existing) throw new Refuse(notFound);
    await assertAttemptRoom(tx, userId, input.date, id);
    const { count } = await tx.dsaAttempt.updateMany({
      where: { id, userId, ...(before && {
        solvedAt: fromDateKey(before.date), timeMinutes: before.timeMinutes, outcome: attemptOutcomeMap.toDb(before.outcome),
      }) },
      data: { outcome: attemptOutcomeMap.toDb(input.outcome), solvedAt: fromDateKey(input.date), timeMinutes: input.timeMinutes },
    });
    if (count && existing.submissionId && input.timeMinutes > 0)
      await tx.dsaSubmission.updateMany({where:{id:existing.submissionId,userId},data:{minutesKnown:true}});
    if (!count) throw new Refuse(before ? staleEdit : notFound);
  });
  return result;
}

/**
 * Delete one attempt. A problem always keeps at least one attempt: deleting
 * the last one is refused (delete the problem instead). Serializable, so two
 * simultaneous deletes can't remove the last two attempts together.
 */
export async function deleteAttempt(userId: string, id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;

  const result = await runSerializable("deleteAttempt", async (tx) => {
    const attempt = await tx.dsaAttempt.findFirst({ where: { id, userId }, select: { userProblemId: true } });
    if (!attempt) throw new Refuse(notFound);
    const remaining = await tx.dsaAttempt.count({ where: { userId, userProblemId: attempt.userProblemId } });
    if (remaining <= 1) throw new Refuse({ ok: false, message: "This is the problem's only attempt. Delete the problem instead." });
    await tx.dsaAttempt.deleteMany({ where: { id, userId } });
  });
  return result;
}
