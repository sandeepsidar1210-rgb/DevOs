import "server-only";
import { addDays } from "@/lib/dates";
import { isGitHubEnabled } from "@/lib/server/auth";
import { getUserToday } from "@/lib/server/preferences";
import { getLinkedAccounts } from "@/features/settings/data/queries";
import { canUnlink } from "@/lib/auth/security-options";
import { currentStreak, bestStreak } from "@/features/dashboard/lib/metrics";
import { githubSnapshot, type GitHubData } from "@/shared/github";
import { languageShares } from "../lib/github";
import { getGitHubData, getGitHubLink } from "./queries";

type Snapshot = NonNullable<Awaited<ReturnType<typeof getGitHubData>>>;

export function presentGitHub(data: Snapshot, today: string): GitHubData {
  const active = new Set(data.days.filter(d => d.count > 0).map(d => d.date));
  const sum = (n: number) => data.days.filter(d => d.date > addDays(today, -n) && d.date <= today)
    .reduce((total, d) => total + d.count, 0);
  return {
    login: data.login, lastSyncedAt: data.lastSyncedAt?.toISOString() ?? null,
    repositories: data.repositories.map(r => ({
      id: r.id, name: r.name, fullName: r.fullName, url: r.url, description: r.description,
      stars: r.stars, primaryLanguage: r.primaryLanguage, isFork: r.isFork, isArchived: r.isArchived,
      pushedAt: r.pushedAt?.toISOString() ?? null,
      languages: languageShares([{ isFork: false, languages: r.languages }]),
    })),
    days: data.days.filter(day => day.date >= addDays(today, -370) && day.date <= today),
    months: data.months.map(({ month, commits, issues, reviews, pullRequests }) => ({ month, commits, issues, reviews, pullRequests })),
    year: sum(365), week: sum(7), streak: currentStreak(active, today), best: bestStreak(active),
    stars: data.repositories.reduce((total, repo) => total + repo.stars, 0),
    languages: languageShares(data.repositories),
  };
}

export async function githubDashboard(userId: string) {
  const [link, clock, methods] = await Promise.all([getGitHubLink(userId), getUserToday(userId), getLinkedAccounts(userId)]);
  const snapshot = link && await getGitHubData(userId, link.githubId);
  return githubSnapshot.parse({
    ...clock, enabled: isGitHubEnabled(), accountId: link?.rowId ?? null,
    canDisconnect: canUnlink(methods.map(m => m.providerId), "github"),
    data: snapshot ? presentGitHub(snapshot, clock.today) : null,
  });
}
