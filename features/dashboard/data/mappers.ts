import type { ActivityCategory as DbActivityCategory, GoalCategory as DbGoalCategory } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { ActivityCategoryKey } from "../lib/metrics";
import type { GoalCategory } from "../types";

export const activityCategoryMap = enumMap<DbActivityCategory, ActivityCategoryKey>({ PROJECTS: "projects", DSA: "dsa", LEARNING: "learning" });

export const goalCategoryMap = enumMap<DbGoalCategory, GoalCategory>({ DSA: "DSA", PROJECT: "Project", LEARNING: "Learning", CAREER: "Career" });
