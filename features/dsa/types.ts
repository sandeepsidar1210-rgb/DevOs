export const difficulties = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof difficulties)[number];

export type Platform = "LeetCode" | "Codeforces" | "GeeksforGeeks" | "HackerRank";

/** "Revisit" marks problems you solved but want to practise again. */
export type ProblemStatus = "Solved" | "Revisit";

/** One solved problem in the user's log. Maps to `DsaAttempt` + `DsaProblem` in the DB design. */
export interface ProblemLog {
  id: string;
  title: string;
  platform: Platform;
  difficulty: Difficulty;
  topics: string[];
  /** ISO date `YYYY-MM-DD`. */
  solvedAt: string;
  timeMinutes: number;
  status: ProblemStatus;
}

export interface ProblemFilters {
  query: string;
  difficulty: Difficulty | "All";
  status: ProblemStatus | "All";
}

export interface TopicCount {
  topic: string;
  count: number;
}
