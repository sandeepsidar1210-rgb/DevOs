import type { Metrics } from "@/shared/practice";
import { addDays, dateRange } from "@/lib/dates";
import { currentStreak, bestStreak } from "@/features/dashboard/lib/metrics";
import { isSolvedOutcome, countByDifficulty, topicCoverage, solvedInLastDays } from "./problems";
import type { UserProblem } from "../types";

export function practiceMetrics(problems: UserProblem[], today: string): Metrics {
  const dates = new Map<string, number>();
  const first: string[] = [];
  const repositoryActivity: NonNullable<Metrics["repositoryActivity"]> = [];
  const recent: Metrics["recent"] = [];
  for (const problem of problems) {
    const solved = new Set<string>();
    for (const attempt of problem.attempts) {
      if (attempt.repository && isSolvedOutcome(attempt.outcome) && attempt.date <= today)
        repositoryActivity.push({ id: attempt.id, title: problem.title, date: attempt.date });
      if (attempt.submission) recent.push({ ...attempt.submission, title: problem.title });
      if (isSolvedOutcome(attempt.outcome) && attempt.date <= today) solved.add(attempt.date);
    }
    for (const date of solved) dates.set(date, (dates.get(date) ?? 0) + 1);
    if (solved.size) first.push([...solved].sort()[0]);
  }
  const days = dateRange(addDays(today, -6), today).map((date) => ({
    date,
    count: dates.get(date) ?? 0,
    total: first.filter((d) => d <= date).length,
  }));
  const active = days.filter((day) => day.count).length;
  const previous = dateRange(addDays(today, -13), addDays(today, -7)).filter((d) => dates.has(d)).length;
  const delta = active - previous;
  const revisits = problems.filter((p) => p.revisit).length;
  const calendar = new Set(dates.keys());
  return {
    streak: currentStreak(calendar, today),
    best: bestStreak(calendar),
    active,
    today: dates.get(today) ?? 0,
    weekly: solvedInLastDays(problems, today, 7),
    insight: !first.length
      ? "Log a solve to start measuring consistency."
      : active +
        " of 7 days with a solve · " +
        (delta === 0 ? "same as last week" : Math.abs(delta) + (delta > 0 ? " more" : " fewer") + " than last week") +
        " · " +
        revisits +
        " to revisit",
    topics: topicCoverage(problems),
    difficulty: countByDifficulty(problems),
    days,
    revisits,
    repositoryActivity: repositoryActivity.sort((a,b) => b.date.localeCompare(a.date)).slice(0, 6),
    recent: recent.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 12),
  };
}
