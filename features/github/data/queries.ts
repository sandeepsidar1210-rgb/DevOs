import "server-only";
import { toDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { languageListSchema } from "../lib/github";

/** The user's linked GitHub sign-in (no tokens), or null. */
export async function getGitHubLink(userId: string): Promise<{ rowId: string; githubId: string } | null> {
  const row = await getDb().account.findFirst({ where: { userId, providerId: "github" }, orderBy: { createdAt: "asc" }, select: { id: true, accountId: true } });
  return row && { rowId: row.id, githubId: row.accountId };
}

/** Synced data for the GitHub identity that's linked NOW; null if never synced (or another identity was). */
export async function getGitHubData(userId: string, githubId: string) {
  const account = await getDb().gitHubAccount.findFirst({
    where: { userId, githubId },
    include: {
      repositories: { orderBy: [{ pushedAt: { sort: "desc", nulls: "last" } }, { name: "asc" }] },
      contributions: { orderBy: { date: "asc" } },
      months: { orderBy: { month: "desc" }, take: 12 },
    },
  });
  if (!account) return null;
  return {
    login: account.login,
    lastSyncedAt: account.lastSyncedAt,
    repositories: account.repositories.map((r) => ({ ...r, languages: languageListSchema.parse(r.languages) })),
    days: account.contributions.map((d) => ({ date: toDateKey(d.date), count: d.count })),
    months: account.months.map((m) => ({ ...m, month: toDateKey(m.month) })).reverse(),
  };
}

/** Repositories a project can be linked to. */
export async function getRepositoryOptions(userId: string): Promise<{ id: string; name: string }[]> {
  return getDb().repository.findMany({ where: { account: { userId } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}
