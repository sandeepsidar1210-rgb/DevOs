import "server-only";

import { fromDateKey } from "@/lib/dates";
import { getDb } from "@/lib/server/db";
import { unexpected, type ActionResult } from "@/lib/server/action-result";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { fetchGitHubData, getGitHubToken, GitHubError } from "./data/client";
import { getGitHubLink } from "./data/queries";
import { SYNC_COOLDOWN_MS, type SyncedRepository } from "./lib/github";

/**
 * GitHub sync (M7). Everything is fetched and validated BEFORE the database
 * is touched, then saved in one transaction, so a failed sync never damages
 * earlier data. Contributions are stored as counts and never become coding time.
 */

const repoData = (r: SyncedRepository) => ({ ...r, languages: r.languages.map((l) => ({ name: l.name, bytes: l.bytes })) });
/** Postgres JSONB doesn't keep key order, so languages are compared as text. */
const languageText = (list: unknown) => JSON.stringify((list as { name: string; bytes: number }[]).map((l) => [l.name, l.bytes]));

/** Copy the linked account's public data. The page calls it when data is stale; the button calls it any time. */
export async function syncGitHub(userId: string): Promise<ActionResult & { status?: number }> {
  const db = getDb();
  try {
    const link = await getGitHubLink(userId);
    if (!link) return { ok: false, status: 409, message: "Connect GitHub in Settings first." };
    const now = new Date();
    const previous = await db.gitHubAccount.findUnique({ where: { userId }, select: { githubId: true, lastSyncedAt: true } });
    if (previous?.githubId === link.githubId && previous.lastSyncedAt && now.getTime() - previous.lastSyncedAt.getTime() < SYNC_COOLDOWN_MS) {
      return { ok: false, status: 429, message: "Synced less than a minute ago. Try again shortly." };
    }
    // The cooldown only follows successful syncs; this also caps failing ones.
    const limit = await consumeRateLimit("githubSync", userId);
    if (!limit.allowed) return { ok: false, status: 429, message: rateLimitedMessage(limit.retryAfter) };

    const data = await fetchGitHubData(await getGitHubToken(userId, link.rowId), now);
    if (data.githubId !== link.githubId) throw new GitHubError("GitHub returned a different account. Reconnect GitHub in Settings.");

    await db.$transaction(
      async (tx) => {
        // Serialize sync with unlink and competing refreshes. A response
        // started before disconnect must never recreate a forgotten snapshot.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM accounts WHERE id = ${link.rowId} AND "userId" = ${userId}
          AND "providerId" = 'github' AND "accountId" = ${data.githubId} FOR UPDATE`;
        if (!locked.length) throw new GitHubError("The linked account changed. Refresh and try again.", 409);
        const latest = await tx.gitHubAccount.findUnique({ where: { userId }, select: { githubId: true, lastSyncedAt: true } });
        if (latest?.githubId === link.githubId && latest.lastSyncedAt && latest.lastSyncedAt > (previous?.lastSyncedAt ?? new Date(0)))
          throw new GitHubError("Another sync finished first. Refresh your data.", 409);
        // Another GitHub identity was linked before: drop its data.
        await tx.gitHubAccount.deleteMany({ where: { userId, githubId: { not: data.githubId } } });
        const account = await tx.gitHubAccount.upsert({
          where: { userId },
          create: { userId, githubId: data.githubId, login: data.login, lastSyncedAt: now },
          update: { login: data.login, lastSyncedAt: now },
        });
        const githubAccountId = account.id;

        // Repositories keep their row (projects link to it); only real changes are written.
        const existing = new Map((await tx.repository.findMany({ where: { githubAccountId } })).map((r) => [r.githubId, r]));
        await tx.repository.deleteMany({ where: { githubAccountId, githubId: { notIn: data.repositories.map((r) => r.githubId) } } });
        await tx.repository.createMany({ data: data.repositories.filter((r) => !existing.has(r.githubId)).map((r) => ({ ...repoData(r), githubAccountId })), skipDuplicates: true });
        for (const repo of data.repositories) {
          const before = existing.get(repo.githubId);
          if (!before) continue;
          const fields = ["name", "fullName", "url", "description", "primaryLanguage", "stars", "isFork", "isArchived"] as const;
          const same =
            fields.every((f) => before[f] === repo[f]) &&
            before.pushedAt?.getTime() === repo.pushedAt?.getTime() &&
            languageText(before.languages) === languageText(repo.languages);
          if (!same) await tx.repository.update({ where: { id: before.id }, data: repoData(repo) });
        }

        // Replace the window GitHub just reported; older history stays.
        const days = data.days.map((d) => ({ githubAccountId, date: fromDateKey(d.date), count: d.count }));
        const months = data.months.map(({ month, ...m }) => ({ githubAccountId, month: fromDateKey(month), ...m }));
        await tx.contributionDay.deleteMany({ where: { githubAccountId, date: { in: days.map((d) => d.date) } } });
        await tx.contributionDay.createMany({ data: days, skipDuplicates: true });
        await tx.contributionMonth.deleteMany({ where: { githubAccountId, month: { in: months.map((m) => m.month) } } });
        await tx.contributionMonth.createMany({ data: months, skipDuplicates: true });
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof GitHubError) return { ok: false, status: error.status, message: error.userMessage };
    unexpected(error instanceof Error ? error.message : "unknown error", "syncGitHub");
    return { ok: false, status: 502, message: "Couldn't sync with GitHub. Try again later." };
  }
  return { ok: true };
}

/** After disconnecting GitHub: delete its synced data. Does nothing while GitHub is still linked. */
export async function forgetGitHub(userId: string): Promise<ActionResult> {
  try {
    if (await getGitHubLink(userId)) return { ok: false, message: "GitHub is still connected." };
    await getDb().gitHubAccount.deleteMany({ where: { userId } });
  } catch (error) {
    return unexpected(error, "forgetGitHub");
  }
  return { ok: true };
}
