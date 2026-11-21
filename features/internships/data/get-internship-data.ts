import "server-only";
import { toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import type { Application, PrepItem } from "../types";
import { prepAreaMap, stageMap } from "./mappers";

/** Most recently updated first. */
export async function getApplications(userId: string): Promise<Application[]> {
  const rows = await getDb().application.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } });
  return rows.map((a) => ({
    id: a.id,
    company: a.company,
    role: a.role,
    location: a.location,
    stage: stageMap.toUi(a.stage),
    updatedAt: toDateKey(a.updatedAt),
    nextStep: a.nextStep ?? undefined,
  }));
}

export async function getPrepItems(userId: string): Promise<PrepItem[]> {
  const rows = await getDb().prepItem.findMany({ where: { userId }, orderBy: [{ area: "asc" }, { position: "asc" }] });
  return rows.map((p) => ({ id: p.id, title: p.title, area: prepAreaMap.toUi(p.area), done: p.done }));
}
