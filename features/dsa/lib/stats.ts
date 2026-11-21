import { isWithinLastDays } from "@/lib/format";
import { difficulties, type Difficulty, type ProblemFilters, type ProblemLog, type TopicCount } from "../types";

/**
 * Pure functions over a problem list. Kept out of components so they can be
 * unit-tested and reused by the dashboard, and later replaced by SQL
 * aggregates if lists get large.
 */

export function countByDifficulty(problems: ProblemLog[]): Record<Difficulty, number> {
  const counts = Object.fromEntries(difficulties.map((d) => [d, 0])) as Record<Difficulty, number>;
  for (const p of problems) counts[p.difficulty] += 1;
  return counts;
}

/** Problems per topic, most practised first. A problem with two topics counts for both. */
export function topicCoverage(problems: ProblemLog[]): TopicCount[] {
  const map = new Map<string, number>();
  for (const p of problems) for (const t of p.topics) map.set(t, (map.get(t) ?? 0) + 1);
  return [...map.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

export function filterProblems(problems: ProblemLog[], filters: ProblemFilters): ProblemLog[] {
  const q = filters.query.trim().toLowerCase();
  return problems.filter(
    (p) =>
      (filters.difficulty === "All" || p.difficulty === filters.difficulty) &&
      (filters.status === "All" || p.status === filters.status) &&
      (q === "" || p.title.toLowerCase().includes(q) || p.topics.some((t) => t.toLowerCase().includes(q))),
  );
}

export function solvedInLastDays(problems: ProblemLog[], reference: string, days: number): number {
  return problems.filter((p) => isWithinLastDays(p.solvedAt, reference, days)).length;
}

export function averageTime(problems: ProblemLog[]): number {
  if (problems.length === 0) return 0;
  return problems.reduce((sum, p) => sum + p.timeMinutes, 0) / problems.length;
}
