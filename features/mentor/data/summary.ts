import "server-only";
import { addDays } from "@/lib/dates";
import { getPreferences, getUserToday } from "@/lib/server/preferences";
import { currentStreak } from "@/features/dashboard/lib/metrics";
import { getUserProblems } from "@/features/dsa/data/queries";
import { problemStatus } from "@/features/dsa/lib/problems";
import { getGitHubData, getGitHubLink } from "@/features/github/data/queries";
import { languageShares } from "@/features/github/lib/github";
import { getApplications, getPrepItems } from "@/features/internships/data/get-internship-data";
import { getProjects } from "@/features/projects/data/queries";
import { getReports } from "@/features/reports/data/get-reports";
import { getSkills } from "@/features/skills/data/queries";

const countBy = <T>(items: T[], keyOf: (item: T) => string) => {
  const counts: Record<string, number> = {};
  for (const item of items) counts[keyOf(item)] = (counts[keyOf(item)] ?? 0) + 1;
  return counts;
};

/**
 * Everything Claude is told about the user, as JSON. Counts plus the names of
 * projects, skills and DSA topics. Deliberately left out: name, email,
 * companies, roles, notes, task and goal texts, problem titles and links,
 * repositories and the GitHub username.
 */
export async function getMentorSummary(userId: string): Promise<string> {
  const [{ today }, preferences, reports, problems, projects, skills, applications, prep, link] = await Promise.all([
    getUserToday(userId),
    getPreferences(userId),
    getReports(userId),
    getUserProblems(userId),
    getProjects(userId),
    getSkills(userId),
    getApplications(userId),
    getPrepItems(userId),
    getGitHubLink(userId),
  ]);
  const github = link && (await getGitHubData(userId, link.githubId));

  return JSON.stringify({
    today,
    weeklyTargets: { codingMinutes: preferences.targetCodingMinutes, dsaProblems: preferences.targetDsaProblems, tasksShipped: preferences.targetTasksShipped },
    lastWeeks: reports.weekly.slice(-4),
    lastMonths: reports.monthly.slice(-3),
    dsa: {
      byStatus: countBy(problems, (p) => problemStatus(p)),
      byDifficulty: countBy(problems, (p) => p.difficulty),
      byTopic: countBy(problems.flatMap((p) => p.topics), (t) => t),
    },
    projects: projects.slice(0, 20).map((p) => ({
      name: p.name,
      status: p.status,
      stack: p.stack,
      tasksDone: p.tasks.filter((t) => t.done).length,
      tasksTotal: p.tasks.length,
      lastUpdated: p.updatedAt.slice(0, 10),
    })),
    skills: skills.slice(0, 50).map((s) => ({ name: s.name, category: s.category, level: s.level, target: s.target })),
    internships: {
      applicationsByStage: countBy(applications, (a) => a.stage),
      upcomingInterviews: applications.flatMap((a) => a.rounds).filter((r) => r.outcome === "Pending" && r.date !== null && r.date >= today).length,
      preparation: countBy(prep, (i) => `${i.area}: ${i.done ? "done" : "to do"}`),
    },
    github: github && {
      contributionsLast30Days: github.days.filter((d) => d.date > addDays(today, -30)).reduce((sum, d) => sum + d.count, 0),
      currentStreakDays: currentStreak(new Set(github.days.filter((d) => d.count > 0).map((d) => d.date)), today),
      languages: languageShares(github.repositories),
    },
  });
}
