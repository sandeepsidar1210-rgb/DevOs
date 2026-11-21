import { isOneOf, isRecord, isString, parseArray } from "@/lib/guards";
import { skillCategories, type SkillCategory, type SkillLevel, type UserSkill } from "../types";

export const SKILL_LEVELS = [1, 2, 3, 4, 5] as const satisfies readonly SkillLevel[];
export const SKILL_NAME_MAX = 40;

export interface SkillFormValues {
  name: string;
  category: SkillCategory;
  level: SkillLevel;
  target: SkillLevel;
}

export type SkillInput = SkillFormValues;
export type SkillErrors = Partial<Record<keyof SkillFormValues, string>>;
export type SkillValidation = { ok: true; data: SkillInput } | { ok: false; errors: SkillErrors };

/**
 * A target below the current level is allowed: it simply counts as
 * "at target" (you've outgrown the goal).
 */
export function validateSkill(values: SkillFormValues, existingNames: string[]): SkillValidation {
  const errors: SkillErrors = {};
  const name = values.name.trim();

  if (!name) errors.name = "Name is required.";
  else if (name.length > SKILL_NAME_MAX) errors.name = `Keep it under ${SKILL_NAME_MAX} characters.`;
  else if (existingNames.some((n) => n.toLowerCase() === name.toLowerCase())) errors.name = "You're already tracking this skill.";

  if (!isOneOf(skillCategories, values.category)) errors.category = "Pick a category.";
  if (!isOneOf(SKILL_LEVELS, values.level)) errors.level = "Pick a level from 1 to 5.";
  if (!isOneOf(SKILL_LEVELS, values.target)) errors.target = "Pick a target from 1 to 5.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { ...values, name } };
}

/** Shape check for Server Action input (untrusted). */
export function parseSkillFormValues(raw: unknown): SkillFormValues | null {
  if (!isRecord(raw)) return null;
  const { name, category, level, target } = raw;
  if (!isString(name) || !isOneOf(skillCategories, category) || !isOneOf(SKILL_LEVELS, level) || !isOneOf(SKILL_LEVELS, target)) return null;
  return { name, category, level, target };
}

export function parseSkill(raw: unknown): UserSkill | null {
  if (!isRecord(raw)) return null;
  const { id, name, category, level, target } = raw;
  if (!isString(id) || !isString(name)) return null;
  if (!isOneOf(skillCategories, category) || !isOneOf(SKILL_LEVELS, level) || !isOneOf(SKILL_LEVELS, target)) return null;
  return { id, name, category, level, target };
}

export function parseSkills(raw: unknown): UserSkill[] | null {
  return parseArray(raw, parseSkill);
}
