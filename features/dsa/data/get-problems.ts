import type { ProblemLog } from "../types";
import { sampleProblems } from "./sample-data";

/** Newest first. Will query `DsaAttempt` joined with `DsaProblem` in Milestone 3. */
export async function getProblems(): Promise<ProblemLog[]> {
  return [...sampleProblems].sort((a, b) => b.solvedAt.localeCompare(a.solvedAt) || b.id.localeCompare(a.id));
}
