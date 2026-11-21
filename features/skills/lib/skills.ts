import { skillCategories, type SkillCategory, type SkillLevel, type UserSkill } from "../types";
import type { SkillInput } from "./validation";

// ---- Pure mutations (the store calls these) ----

export function createSkill(list: UserSkill[], input: SkillInput, id: string): UserSkill[] {
  return [...list, { id, ...input }];
}

export function updateSkill(list: UserSkill[], id: string, input: SkillInput): UserSkill[] {
  return list.map((s) => (s.id === id ? { ...s, ...input } : s));
}

export function deleteSkill(list: UserSkill[], id: string): UserSkill[] {
  return list.filter((s) => s.id !== id);
}

export function setSkillLevel(list: UserSkill[], id: string, level: SkillLevel): UserSkill[] {
  return list.map((s) => (s.id === id ? { ...s, level } : s));
}

// ---- Derived progress ----

/**
 * Overall progress toward targets, 0–100: levels earned (capped at each
 * target) divided by levels targeted. A skill above target can't make up
 * for one below it.
 */
export function targetProgress(skills: UserSkill[]): number {
  const targeted = skills.reduce((sum, s) => sum + s.target, 0);
  if (targeted === 0) return 0;
  const earned = skills.reduce((sum, s) => sum + Math.min(s.level, s.target), 0);
  return Math.round((earned / targeted) * 100);
}

export function averageLevel(skills: UserSkill[]): number {
  if (skills.length === 0) return 0;
  return skills.reduce((sum, s) => sum + s.level, 0) / skills.length;
}

// ---- Existing helpers ----

export function skillGap(skill: UserSkill): number {
  return Math.max(0, skill.target - skill.level);
}

/** Skills furthest from their target first; ties go to the lower current level. */
export function focusSkills(skills: UserSkill[], limit = 5): UserSkill[] {
  return skills
    .filter((s) => skillGap(s) > 0)
    .sort((a, b) => skillGap(b) - skillGap(a) || a.level - b.level || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Groups skills by category, in the canonical category order, omitting empty groups. */
export function groupByCategory(skills: UserSkill[]): { category: SkillCategory; skills: UserSkill[] }[] {
  return skillCategories
    .map((category) => ({ category, skills: skills.filter((s) => s.category === category) }))
    .filter((g) => g.skills.length > 0);
}
