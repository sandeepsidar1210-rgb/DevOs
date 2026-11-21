"use server";

import { refresh } from "next/cache";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, isUniqueViolation, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { isOneOf, isString } from "@/lib/guards";
import { skillCategoryMap } from "./data/mappers";
import { parseSkillFormValues, SKILL_LEVELS, validateSkill, type SkillErrors } from "./lib/validation";

/** Skill mutations — same pattern as features/projects/actions.ts. */

const duplicateName: ActionResult<SkillErrors> = { ok: false, fieldErrors: { name: "You're already tracking this skill." } };

async function otherSkillNames(userId: string, exceptId?: string): Promise<string[]> {
  const rows = await getDb().skill.findMany({ where: { userId, NOT: exceptId ? { id: exceptId } : undefined }, select: { name: true } });
  return rows.map((r) => r.name);
}

export async function createSkillAction(raw: unknown): Promise<ActionResult<SkillErrors>> {
  const values = parseSkillFormValues(raw);
  if (!values) return invalidInput;
  const userId = await getCurrentUserId();

  const result = validateSkill(values, await otherSkillNames(userId));
  if (!result.ok) return { ok: false, fieldErrors: result.errors };
  const { name, category, level, target } = result.data;

  try {
    await getDb().skill.create({ data: { userId, name, category: skillCategoryMap.toDb(category), level, target } });
  } catch (error) {
    if (isUniqueViolation(error)) return duplicateName;
    return unexpected(error, "createSkill");
  }
  refresh();
  return { ok: true };
}

export async function updateSkillAction(id: unknown, raw: unknown): Promise<ActionResult<SkillErrors>> {
  const values = parseSkillFormValues(raw);
  if (!isString(id) || !values) return invalidInput;
  const userId = await getCurrentUserId();

  const result = validateSkill(values, await otherSkillNames(userId, id));
  if (!result.ok) return { ok: false, fieldErrors: result.errors };
  const { name, category, level, target } = result.data;

  try {
    const { count } = await getDb().skill.updateMany({
      where: { id, userId },
      data: { name, category: skillCategoryMap.toDb(category), level, target },
    });
    if (count === 0) return notFound;
  } catch (error) {
    if (isUniqueViolation(error)) return duplicateName;
    return unexpected(error, "updateSkill");
  }
  refresh();
  return { ok: true };
}

export async function setSkillLevelAction(id: unknown, level: unknown): Promise<ActionResult> {
  if (!isString(id) || !isOneOf(SKILL_LEVELS, level)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    const { count } = await getDb().skill.updateMany({ where: { id, userId }, data: { level } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "setSkillLevel");
  }
  refresh();
  return { ok: true };
}

export async function deleteSkillAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    const { count } = await getDb().skill.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteSkill");
  }
  refresh();
  return { ok: true };
}
