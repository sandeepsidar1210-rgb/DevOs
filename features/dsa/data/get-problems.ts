import "server-only";
import { toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import type { ProblemLog } from "../types";
import { difficultyMap, platformMap, problemStatusMap } from "./mappers";

/** The user's solved-problem log, newest first (attempt joined with the shared problem catalog). */
export async function getProblems(userId: string): Promise<ProblemLog[]> {
  const rows = await getDb().dsaAttempt.findMany({
    where: { userId },
    orderBy: [{ solvedAt: "desc" }, { createdAt: "desc" }],
    include: { problem: true },
  });
  return rows.map((a) => ({
    id: a.id,
    title: a.problem.title,
    platform: platformMap.toUi(a.problem.platform),
    difficulty: difficultyMap.toUi(a.problem.difficulty),
    topics: a.problem.topics,
    solvedAt: toDateKey(a.solvedAt),
    timeMinutes: a.timeMinutes,
    status: problemStatusMap.toUi(a.status),
  }));
}
