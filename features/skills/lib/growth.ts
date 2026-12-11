import { z } from "zod";
import { optionalId, optionalLink, requiredText } from "@/lib/validation/fields";

/** Evidence and learning goals (M6): schemas shared by forms and Server Actions. */
export const GROWTH_LIMITS = { evidencePerSkill: 30, learningGoals: 100 } as const;

export const evidenceInputSchema = z.object({
  title: requiredText(200, "Say what shows this skill."),
  url: optionalLink,
  projectId: optionalId,
  userProblemId: optionalId,
});

export const learningGoalInputSchema = z.object({
  title: requiredText(200, "Say what you want to learn."),
  url: optionalLink,
  skillId: optionalId,
  progress: z.number({ error: "Pick your progress." }).int().min(0).max(100),
});

export interface SkillEvidence {
  id: string;
  skillId: string;
  title: string;
  url: string | null;
  /** The linked project or problem, if it still exists. */
  source: { kind: "project" | "problem"; name: string } | null;
}

export interface LearningGoal {
  id: string;
  title: string;
  url: string | null;
  skillId: string | null;
  progress: number;
}

export interface NamedOption {
  id: string;
  name: string;
}

export interface SkillGrowth {
  evidence: SkillEvidence[];
  learningGoals: LearningGoal[];
  projects: NamedOption[];
  problems: NamedOption[];
}
