import "server-only";
import { getDb } from "@/lib/server/db";
import type { SkillGrowth } from "../lib/growth";

/** Evidence, learning goals, and what can be linked as evidence (solved problems only). */
export async function getSkillGrowth(userId: string): Promise<SkillGrowth> {
  const db = getDb();
  const [evidence, learningGoals, projects, problems] = await Promise.all([
    db.skillEvidence.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { project: { select: { name: true } }, userProblem: { select: { title: true } } },
    }),
    db.learningGoal.findMany({ where: { userId }, orderBy: [{ progress: "asc" }, { createdAt: "asc" }] }),
    db.project.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.dsaUserProblem.findMany({
      where: { userId, attempts: { some: { outcome: { in: ["SOLVED", "SOLVED_WITH_HELP"] } } } },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);
  return {
    evidence: evidence.map((e) => ({
      id: e.id,
      skillId: e.skillId,
      title: e.title,
      url: e.url,
      source: e.project ? { kind: "project", name: e.project.name } : e.userProblem ? { kind: "problem", name: e.userProblem.title } : null,
    })),
    learningGoals: learningGoals.map(({ id, title, url, skillId, progress }) => ({ id, title, url, skillId, progress })),
    projects,
    problems: problems.map((p) => ({ id: p.id, name: p.title })),
  };
}
