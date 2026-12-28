import "server-only";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { getGitHubLink } from "@/features/github/data/queries";
import { reads } from "@/shared/daily";
import { getUserProblems } from "./queries";
import { problemStatus, solvedProblems } from "../lib/problems";
import { practiceMetrics } from "../lib/analytics";

export async function practiceView(userId: string) {
  const db = getDb();
  const where = { userId, platform: "LEETCODE" as const };
  const [clock, problems, profile, history, link] = await Promise.all([
    getUserToday(userId),
    getUserProblems(userId),
    db.dsaProfile.findFirst({ where }),
    db.dsaSync.findMany({ where, orderBy: { createdAt: "desc" }, take: 6 }),
    getGitHubLink(userId),
  ]);
  const repos = link
    ? await db.repository.findMany({
        where: { account: { userId, githubId: link.githubId } },
        select: { id: true, fullName: true },
        orderBy: { fullName: "asc" },
      })
    : [];
  return reads.practice.parse({
    ...clock,
    solved: solvedProblems(problems).length,
    problems: problems.map((p) => ({ ...p, status: problemStatus(p) })),
    metrics: practiceMetrics(problems, clock.today),
    tracking: {
      profile: profile && {
        id: profile.id,
        username: profile.username,
        repositoryId: profile.repositoryId,
        lastSuccess: profile.lastSuccess?.toISOString() ?? null,
      },
      sources: repos.map((r) => ({ id: r.id, name: r.fullName })),
      history: history.map((e) => ({
        id: e.id,
        at: e.createdAt.toISOString(),
        success: e.success,
        message: e.message,
      })),
    },
  });
}
