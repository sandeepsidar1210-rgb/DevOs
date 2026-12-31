import { difficulties, platforms, attemptOutcomes, problemStatuses } from "@/shared/options";
export { difficulties, platforms, attemptOutcomes, problemStatuses };

export type Difficulty = (typeof difficulties)[number] | "Unknown";


export type Platform = (typeof platforms)[number];

export interface TopicCount {
  topic: string;
  count: number;
}

// ─── Since M5b: a user's own problems, each with its attempts ───────────────

/** The result of one attempt (M5b decision C). */

export type AttemptOutcome = (typeof attemptOutcomes)[number];

/** Shown per problem; computed, never stored (see `problemStatus`). */

export type ProblemDisplayStatus = (typeof problemStatuses)[number];

export interface AttemptEntry {
  repository?: boolean;
  submission?: import("zod").infer<typeof import("@/shared/practice").submission> | null;
  id: string;
  /** ISO date `YYYY-MM-DD`. */
  date: string;
  timeMinutes: number;
  outcome: AttemptOutcome;
}

/** One problem in the user's log: their own details plus every attempt (newest first). */
export interface UserProblem {
  learning?: import("zod").infer<typeof import("@/shared/practice").journal>["learning"];
  notes?: string;
  imported?: boolean;
  externalProblemId?: string | null;
  id: string;
  title: string;
  platform: Platform;
  /** The shared catalog's identity for this problem (with the platform). */
  slug: string;
  difficulty: Difficulty;
  topics: string[];
  url: string | null;
  revisit: boolean;
  attempts: AttemptEntry[];
}

export interface UserProblemFilters {
  query: string;
  difficulty: Difficulty | "All";
  status: ProblemDisplayStatus | "All";
  platform: Platform | "All";
}
