import { skillCategories, type SkillCategory, type UserSkill } from "../types";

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
