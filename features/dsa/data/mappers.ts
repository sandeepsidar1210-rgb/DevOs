import type { AttemptOutcome as DbAttemptOutcome, Difficulty as DbDifficulty, Platform as DbPlatform } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { AttemptOutcome, Difficulty, Platform } from "../types";

export const difficultyMap = enumMap<DbDifficulty, Difficulty>({ EASY: "Easy", MEDIUM: "Medium", HARD: "Hard", UNKNOWN: "Unknown" });

export const platformMap = enumMap<DbPlatform, Platform>({
  LEETCODE: "LeetCode",
  CODEFORCES: "Codeforces",
  GEEKSFORGEEKS: "GeeksforGeeks",
  HACKERRANK: "HackerRank",
});

export const attemptOutcomeMap = enumMap<DbAttemptOutcome, AttemptOutcome>({
  SOLVED: "Solved",
  SOLVED_WITH_HELP: "Solved with help",
  NOT_SOLVED: "Not solved",
});
