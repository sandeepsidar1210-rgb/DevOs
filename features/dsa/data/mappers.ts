import type { Difficulty as DbDifficulty, Platform as DbPlatform, ProblemStatus as DbProblemStatus } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { Difficulty, Platform, ProblemStatus } from "../types";

export const difficultyMap = enumMap<DbDifficulty, Difficulty>({ EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" });

export const platformMap = enumMap<DbPlatform, Platform>({
  LEETCODE: "LeetCode",
  CODEFORCES: "Codeforces",
  GEEKSFORGEEKS: "GeeksforGeeks",
  HACKERRANK: "HackerRank",
});

export const problemStatusMap = enumMap<DbProblemStatus, ProblemStatus>({ SOLVED: "Solved", REVISIT: "Revisit" });
