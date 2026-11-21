import "server-only";
import { getDb } from "@/lib/server/db";
import { isOneOf } from "@/lib/guards";
import { SKILL_LEVELS } from "../lib/validation";
import type { SkillLevel, UserSkill } from "../types";
import { skillCategoryMap } from "./mappers";

/** Clamp a stored integer into the 1–5 union (the DB column is a plain Int). */
function toLevel(value: number): SkillLevel {
  return isOneOf(SKILL_LEVELS, value) ? value : value < 1 ? 1 : 5;
}

/** The user's skills in the order they were added. */
export async function getSkills(userId: string): Promise<UserSkill[]> {
  const rows = await getDb().skill.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    category: skillCategoryMap.toUi(s.category),
    level: toLevel(s.level),
    target: toLevel(s.target),
  }));
}
