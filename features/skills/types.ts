export const skillCategories = ["Languages", "Frontend", "Backend", "CS Fundamentals", "Tools"] as const;
export type SkillCategory = (typeof skillCategories)[number];

/** 1 = Aware … 5 = Expert. A union type stops a level of 7 at compile time. */
export type SkillLevel = 1 | 2 | 3 | 4 | 5;

export const levelLabels: Record<SkillLevel, string> = {
  1: "Aware",
  2: "Beginner",
  3: "Comfortable",
  4: "Proficient",
  5: "Expert",
};

/** Maps to `Skill` + `UserSkill` in the DB design. */
export interface UserSkill {
  id: string;
  name: string;
  category: SkillCategory;
  level: SkillLevel;
  target: SkillLevel;
}
