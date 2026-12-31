import { matchesProblem } from "@/shared/options";
import { isWithinLastDays } from "@/lib/format";
import { problemSlug, slugify } from "./urls";
import {
  difficulties,
  type AttemptEntry,
  type AttemptOutcome,
  type Difficulty,
  type ProblemDisplayStatus,
  type TopicCount,
  type UserProblem,
  type UserProblemFilters,
} from "../types";

/**
 * Pure rules over a user's problems and attempts (M5b). Unit-tested; used by
 * the DSA page and the dashboard.
 *
 * Definitions (docs/milestones/05b-plan.md §4):
 * - a problem is SOLVED when at least one attempt is solved (with or without help),
 * - displayed status: Revisit if flagged, else Solved if solved, else Unsolved,
 * - counts, splits and coverage are per DISTINCT solved problem,
 * - "this week" = problems with a solved attempt in the window (re-solves count),
 * - average time = over solved attempts.
 * With one attempt per problem (all data before M5b) these equal the old numbers.
 */

export function isSolvedOutcome(outcome: AttemptOutcome): boolean {
  return outcome === "Solved" || outcome === "Solved with help";
}

export function isSolved(problem: UserProblem): boolean {
  return problem.attempts.some((a) => isSolvedOutcome(a.outcome));
}

export function problemStatus(problem: UserProblem): ProblemDisplayStatus {
  if (problem.revisit) return "Revisit";
  return isSolved(problem) ? "Solved" : "Unsolved";
}

/** The most recent attempt (attempts are kept newest first, but don't rely on it). */
export function latestAttempt(problem: UserProblem): AttemptEntry | null {
  return problem.attempts.reduce<AttemptEntry | null>((best, a) => (!best || a.date > best.date ? a : best), null);
}

export interface ProblemSummary {
  attemptCount: number;
  lastDate: string | null;
  lastMinutes: number | null;
  /** Fastest SOLVED attempt; null if never solved. */
  bestMinutes: number | null;
}

export function problemSummary(problem: UserProblem): ProblemSummary {
  const last = latestAttempt(problem);
  const solvedTimes = problem.attempts.filter((a) => isSolvedOutcome(a.outcome) && a.submission?.minutesKnown !== false && (!a.repository || a.timeMinutes > 0)).map((a) => a.timeMinutes);
  return {
    attemptCount: problem.attempts.length,
    lastDate: last?.date ?? null,
    lastMinutes: last?.submission?.minutesKnown === false || (last?.repository && !last.timeMinutes) ? null : last?.timeMinutes ?? null,
    bestMinutes: solvedTimes.length > 0 ? Math.min(...solvedTimes) : null,
  };
}

export function solvedProblems(problems: UserProblem[]): UserProblem[] {
  return problems.filter(isSolved);
}

/** Distinct solved problems per difficulty. */
export function countByDifficulty(problems: UserProblem[]): Record<Exclude<Difficulty, "Unknown">, number> & { Unknown?: number } {
  const counts = Object.fromEntries(difficulties.map((d) => [d, 0])) as Record<Difficulty, number>;
  for (const p of solvedProblems(problems)) counts[p.difficulty] = (counts[p.difficulty] ?? 0) + 1;
  return counts;
}

/** Distinct solved problems per topic, most practised first. A problem with two topics counts for both. */
export function topicCoverage(problems: UserProblem[]): TopicCount[] {
  const map = new Map<string, number>();
  for (const p of solvedProblems(problems)) for (const t of p.topics) map.set(t, (map.get(t) ?? 0) + 1);
  return [...map.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** Problems with at least one solved attempt within the `days` calendar days ending on `reference`. */
export function solvedInLastDays(problems: UserProblem[], reference: string, days: number): number {
  return problems.filter((p) => p.attempts.some((a) => isSolvedOutcome(a.outcome) && isWithinLastDays(a.date, reference, days))).length;
}

/** Average minutes over all solved attempts (0 when none). */
export function averageSolveTime(problems: UserProblem[]): number {
  const times = problems.flatMap((p) => p.attempts.filter((a) => isSolvedOutcome(a.outcome) && a.submission?.minutesKnown !== false && (!a.repository || a.timeMinutes > 0)).map((a) => a.timeMinutes));
  return times.length === 0 ? 0 : times.reduce((s, t) => s + t, 0) / times.length;
}

export function filterProblems(problems: UserProblem[], filters: UserProblemFilters): UserProblem[] {
  return problems.filter(p => matchesProblem(p, problemStatus(p), filters));
}

/** Most recently attempted first; ties by title. */
export function sortByRecent(problems: UserProblem[]): UserProblem[] {
  return [...problems].sort((a, b) => {
    const da = latestAttempt(a)?.date ?? "";
    const db = latestAttempt(b)?.date ?? "";
    return db.localeCompare(da) || a.title.localeCompare(b.title);
  });
}

/** The user's distinct topics (first spelling wins), for suggestions in the form. */
export function knownTopics(problems: UserProblem[]): string[] {
  const seen = new Map<string, string>();
  for (const p of problems) for (const t of p.topics) if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export interface TrackedCandidate {
  platform: UserProblem["platform"];
  /** Catalog slug (identity). */
  slug: string;
  title: string;
  url: string | null;
}

/**
 * Which of the user's problems a new log refers to, if any. Same rule on the
 * client (the "you already track this" notice) and the server:
 * 1. same platform and the same catalog slug (from the link, else the title);
 * 2. otherwise same platform and the same title (slugified), so a problem
 *    first logged by title isn't duplicated when it's later logged by link,
 *    or vice versa. Not when both have links: two different links are two
 *    different problems, whatever their titles.
 */
export function findTrackedProblem<T extends TrackedCandidate>(
  problems: readonly T[],
  input: { platform: UserProblem["platform"]; title: string; urlSlug: string | null },
): T | null {
  const identity = problemSlug(input.title, input.urlSlug);
  const bySlug = problems.find((p) => p.platform === input.platform && p.slug === identity);
  if (bySlug) return bySlug;
  const titleSlug = slugify(input.title);
  if (!titleSlug) return null;
  return problems.find((p) => p.platform === input.platform && slugify(p.title) === titleSlug && (input.urlSlug === null || p.url === null)) ?? null;
}
