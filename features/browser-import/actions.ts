"use server";

import { refresh } from "next/cache";
import { isRecord } from "@/lib/guards";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, unexpected } from "@/lib/server/action-result";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { projectStatusMap } from "@/features/projects/data/mappers";
import { parseProjects, validateProject } from "@/features/projects/lib/validation";
import { skillCategoryMap } from "@/features/skills/data/mappers";
import { parseSkills, validateSkill } from "@/features/skills/lib/validation";

/** Upper bound so a tampered request can't make us insert thousands of rows. */
const MAX_ITEMS = 200;

export type ImportResult =
  | { ok: true; projects: { imported: number; skipped: number }; skills: { imported: number; skipped: number } }
  | { ok: false; message: string };

/**
 * One-time import of Projects/Skills saved in localStorage during
 * Milestone 2b. Everything from the browser is untrusted: it's parsed,
 * validated with the normal rules, and items whose names already exist
 * (e.g. the sample projects you never deleted) are skipped.
 */
export async function importBrowserDataAction(raw: unknown): Promise<ImportResult> {
  if (!isRecord(raw)) return invalidInput as ImportResult;
  const projects = raw.projects == null ? [] : parseProjects(raw.projects);
  const skills = raw.skills == null ? [] : parseSkills(raw.skills);
  if (!projects || !skills || projects.length > MAX_ITEMS || skills.length > MAX_ITEMS) return invalidInput as ImportResult;

  const userId = await getCurrentUserId();
  const limit = await consumeRateLimit("browserImport", userId);
  if (!limit.allowed) return { ok: false, message: rateLimitedMessage(limit.retryAfter) };
  const db = getDb();
  const result = { ok: true as const, projects: { imported: 0, skipped: 0 }, skills: { imported: 0, skipped: 0 } };

  try {
    const projectNames = (await db.project.findMany({ where: { userId }, select: { name: true } })).map((p) => p.name);
    for (const p of projects) {
      const check = validateProject({ ...p, stack: p.stack.join(", ") }, projectNames);
      if (!check.ok) {
        result.projects.skipped += 1;
        continue;
      }
      const updatedAt = new Date(p.updatedAt);
      const when = Number.isNaN(updatedAt.getTime()) ? new Date() : updatedAt;
      await db.project.create({
        data: {
          userId,
          name: check.data.name,
          description: check.data.description,
          status: projectStatusMap.toDb(check.data.status),
          stack: check.data.stack,
          createdAt: when,
          updatedAt: when,
          tasks: { create: check.data.tasks.map((t, position) => ({ title: t.title, done: t.done, position, completedAt: t.done ? when : null })) },
        },
      });
      projectNames.push(check.data.name);
      result.projects.imported += 1;
    }

    const skillNames = (await db.skill.findMany({ where: { userId }, select: { name: true } })).map((s) => s.name);
    for (const s of skills) {
      const check = validateSkill(s, skillNames);
      if (!check.ok) {
        result.skills.skipped += 1;
        continue;
      }
      const { name, category, level, target } = check.data;
      await db.skill.create({ data: { userId, name, category: skillCategoryMap.toDb(category), level, target } });
      skillNames.push(name);
      result.skills.imported += 1;
    }
  } catch (error) {
    return unexpected(error, "importBrowserData");
  }

  refresh();
  return result;
}
