import "server-only";
import { getDb } from "@/lib/server/db";
import type { Project } from "../types";
import { projectStatusMap } from "./mappers";

/** The user's projects with ordered tasks, most recently updated first. */
export async function getProjects(userId: string): Promise<Project[]> {
  const rows = await getDb().project.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: { tasks: { orderBy: { position: "asc" }, select: { id: true, title: true, done: true } }, repository: { select: { id: true, name: true, url: true } } },
  });

  // Map DB rows to the plain, serialisable shape the UI uses.
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    status: projectStatusMap.toUi(p.status),
    stack: p.stack,
    tasks: p.tasks,
    repository: p.repository,
    updatedAt: p.updatedAt.toISOString(),
  }));
}

/** Tasks marked done within [from, to) — for "tasks shipped this week". */
export async function countTasksCompletedBetween(userId: string, from: Date, to: Date): Promise<number> {
  return getDb().projectTask.count({
    where: { done: true, completedAt: { gte: from, lt: to }, project: { userId } },
  });
}
