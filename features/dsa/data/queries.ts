import "server-only";
import { addDays, fromDateKey, toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { isSolvedOutcome, sortByRecent } from "../lib/problems";
import { attemptOutcomes, type UserProblem } from "../types";
import { attemptOutcomeMap, difficultyMap, platformMap } from "./mappers";

/**
 * The user's DSA log (M5b): each of THEIR problems with its own details and
 * every attempt (newest first). The shared catalog contributes only identity
 * (platform + slug). Most recently attempted problems first.
 */
export async function getUserProblems(userId: string): Promise<UserProblem[]> {
  const rows = await getDb().dsaUserProblem.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      difficulty: true,
      topics: true,
      url: true,
      revisit: true,
      learning: true, notes: true, imported: true, externalProblemId: true,
      problem: { select: { platform: true, slug: true } },
      attempts: {
        orderBy: [{ solvedAt: "desc" }, { createdAt: "desc" }],
        select: { id: true, repositoryKey: true, solvedAt: true, timeMinutes: true, outcome: true,
          submission: { select: { externalId: true, submittedAt: true, accepted: true, language: true, origin: true, minutesKnown: true } } },
      },
    },
  });

  return sortByRecent(
    rows.map((p) => ({
      id: p.id,
      title: p.title,
      platform: platformMap.toUi(p.problem.platform),
      slug: p.problem.slug,
      difficulty: difficultyMap.toUi(p.difficulty),
      topics: p.topics,
      url: p.url,
      revisit: p.revisit,
      imported: p.imported, notes: p.notes, externalProblemId: p.externalProblemId,
      learning: p.learning === "Practicing" || p.learning === "Confident" ? p.learning : "Learning",
      attempts: p.attempts.map((a) => ({ id: a.id, date: toDateKey(a.solvedAt), timeMinutes: a.timeMinutes, outcome: attemptOutcomeMap.toUi(a.outcome),
        ...(a.repositoryKey ? { repository: true } : {}),
        submission: a.submission ? { ...a.submission, submittedAt: a.submission.submittedAt.toISOString() } : null })),
    })),
  );
}

/** Database values of the outcomes that count as solved (same rule as `isSolvedOutcome`). */
export const SOLVED_OUTCOMES = attemptOutcomes.filter(isSolvedOutcome).map(attemptOutcomeMap.toDb);

/**
 * Just the two numbers the dashboard shows, counted in SQL instead of loading
 * every problem and attempt. Same definitions as the DSA page
 * (`solvedProblems`, `solvedInLastDays(…, 7)`): distinct problems with a
 * solved attempt, overall and in the 7 days ending `today`.
 */
export async function getDsaCounts(userId: string, today: string): Promise<{ solved: number; solvedThisWeek: number }> {
  const db = getDb();
  const solvedAttempt = { outcome: { in: SOLVED_OUTCOMES } };
  const [solved, solvedThisWeek] = await Promise.all([
    db.dsaUserProblem.count({ where: { userId, attempts: { some: solvedAttempt } } }),
    db.dsaUserProblem.count({
      where: { userId, attempts: { some: { ...solvedAttempt, solvedAt: { gte: fromDateKey(addDays(today, -6)), lte: fromDateKey(today) } } } },
    }),
  ]);
  return { solved, solvedThisWeek };
}
