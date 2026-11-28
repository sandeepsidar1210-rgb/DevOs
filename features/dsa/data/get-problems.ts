import "server-only";
import { toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import type { ProblemLog } from "../types";
import { difficultyMap, platformMap, problemStatusMap } from "./mappers";

/**
 * The user's solved-problem log, newest first.
 * Title, difficulty and topics come from the user's OWN attempt (M5 decision 1);
 * the shared catalog only supplies the platform (identity).
 */
export async function getProblems(userId: string): Promise<ProblemLog[]> {
  const rows = await getDb().dsaAttempt.findMany({
    where: { userId },
    orderBy: [{ solvedAt: "desc" }, { createdAt: "desc" }],
    include: { problem: { select: { platform: true } } },
  });
  return rows.map((a) => ({
    id: a.id,
    title: a.title,
    platform: platformMap.toUi(a.problem.platform),
    difficulty: difficultyMap.toUi(a.difficulty),
    topics: a.topics,
    solvedAt: toDateKey(a.solvedAt),
    timeMinutes: a.timeMinutes,
    status: problemStatusMap.toUi(a.status),
  }));
}
