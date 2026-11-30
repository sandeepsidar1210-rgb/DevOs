export const difficulties = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof difficulties)[number];

export const platforms = ["LeetCode", "Codeforces", "GeeksforGeeks", "HackerRank"] as const;
export type Platform = (typeof platforms)[number];

export interface TopicCount {
  topic: string;
  count: number;
}

// ─── Since M5b: a user's own problems, each with its attempts ───────────────

/** The result of one attempt (M5b decision C). */
export const attemptOutcomes = ["Solved", "Solved with help", "Not solved"] as const;
export type AttemptOutcome = (typeof attemptOutcomes)[number];

/** Shown per problem; computed, never stored (see `problemStatus`). */
export const problemStatuses = ["Solved", "Revisit", "Unsolved"] as const;
export type ProblemDisplayStatus = (typeof problemStatuses)[number];

export interface AttemptEntry {
  id: string;
  /** ISO date `YYYY-MM-DD`. */
  date: string;
  timeMinutes: number;
  outcome: AttemptOutcome;
}

/** One problem in the user's log: their own details plus every attempt (newest first). */
export interface UserProblem {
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
