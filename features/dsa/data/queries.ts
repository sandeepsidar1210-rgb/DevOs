import "server-only";
import { toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { sortByRecent } from "../lib/problems";
import type { UserProblem } from "../types";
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
      problem: { select: { platform: true, slug: true } },
      attempts: {
        orderBy: [{ solvedAt: "desc" }, { createdAt: "desc" }],
        select: { id: true, solvedAt: true, timeMinutes: true, outcome: true },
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
      attempts: p.attempts.map((a) => ({ id: a.id, date: toDateKey(a.solvedAt), timeMinutes: a.timeMinutes, outcome: attemptOutcomeMap.toUi(a.outcome) })),
    })),
  );
}
