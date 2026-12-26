import "server-only";
import { fromDateKey, toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { activityCategoryMap } from "@/features/dashboard/data/mappers";
import type { ActivityEntry, ProjectOption } from "../types";

/**
 * The user's time entries between `start` and `end` (inclusive, YYYY-MM-DD),
 * newest day first and in logging order within a day. Scoped by `userId`;
 * the project join can only ever return the user's own project, because the
 * actions only link those (checked in the same transaction as the write).
 */
export async function getActivityEntries(userId: string, start: string, end: string, latest?: number): Promise<ActivityEntry[]> {
  const rows = await getDb().activityLog.findMany({
    where: { userId, date: { gte: fromDateKey(start), lte: fromDateKey(end) } },
    take: latest,
    orderBy: [{ date: "desc" }, { createdAt: latest ? "desc" : "asc" }, { id: "asc" }],
    select: {
      id: true,
      date: true,
      category: true,
      minutes: true,
      note: true,
      source: true,
      project: { select: { id: true, name: true, userId: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    date: toDateKey(r.date),
    category: activityCategoryMap.toUi(r.category),
    minutes: r.minutes,
    note: r.note,
    // Defence in depth: never show another user's project name, even if a link were somehow wrong.
    project: r.project && r.project.userId === userId ? { id: r.project.id, name: r.project.name } : null,
    editable: r.source === "MANUAL",
  }));
}

/** The user's projects, for the "link to a project" select. */
export async function getProjectOptions(userId: string): Promise<ProjectOption[]> {
  return getDb().project.findMany({
    where: { userId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
}
