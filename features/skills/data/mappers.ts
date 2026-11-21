import type { SkillCategory as DbSkillCategory } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { SkillCategory } from "../types";

export const skillCategoryMap = enumMap<DbSkillCategory, SkillCategory>({
  LANGUAGES: "Languages",
  FRONTEND: "Frontend",
  BACKEND: "Backend",
  CS_FUNDAMENTALS: "CS Fundamentals",
  TOOLS: "Tools",
});
