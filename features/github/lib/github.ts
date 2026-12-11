import { z } from "zod";
import { addDays } from "@/lib/dates";

/**
 * Pure GitHub logic (M7): the GraphQL query, validation of its response, and
 * the maths behind the page. No network or database here.
 *
 * Needs only the scopes sign-in already asks for (read:user, user:email):
 * public repositories and the contribution calendar. No write access, no
 * private repositories.
 */

export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;
/** Manual syncs closer together than this are refused (protects GitHub's rate limit). */
export const SYNC_COOLDOWN_MS = 60 * 1000;
export const TREND_MONTHS = 12;
export const REPOS_PER_PAGE = 100;
export const MAX_REPO_PAGES = 5;

export function isStale(lastSyncedAt: Date | null, now: Date): boolean {
  return lastSyncedAt === null || now.getTime() - lastSyncedAt.getTime() >= STALE_AFTER_MS;
}

// ─── Query ──────────────────────────────────────────────────────────────────

/** First days of the last `TREND_MONTHS` months (UTC), oldest first. */
export function trendMonths(now: Date): string[] {
  return Array.from({ length: TREND_MONTHS }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (TREND_MONTHS - 1 - i), 1)).toISOString().slice(0, 10),
  );
}

/** Profile, the past year's contribution calendar, and one aliased block (m0…) per trend month. */
export function profileQuery(now: Date): string {
  const months = trendMonths(now).map((start, i) => {
    const from = new Date(`${start}T00:00:00Z`);
    const monthEnd = Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1) - 1000;
    const to = new Date(Math.min(monthEnd, now.getTime()));
    return `m${i}: contributionsCollection(from: "${from.toISOString()}", to: "${to.toISOString()}") { totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions }`;
  });
  return `query { viewer { databaseId login contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } } ${months.join(" ")} } }`;
}

export const REPOSITORIES_QUERY = `query ($after: String) { viewer { repositories(first: ${REPOS_PER_PAGE}, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, orderBy: { field: PUSHED_AT, direction: DESC }) {
  pageInfo { hasNextPage endCursor }
  nodes { id name nameWithOwner url description stargazerCount isFork isArchived pushedAt primaryLanguage { name } languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } } }
} } }`;

// ─── Response validation (untrusted) ────────────────────────────────────────

const count = z.number().int().min(0);

const monthSchema = z
  .object({ totalCommitContributions: count, totalPullRequestContributions: count, totalIssueContributions: count, totalPullRequestReviewContributions: count })
  .transform((m) => ({
    commits: m.totalCommitContributions,
    pullRequests: m.totalPullRequestContributions,
    issues: m.totalIssueContributions,
    reviews: m.totalPullRequestReviewContributions,
  }));

const viewerSchema = z.object({
  viewer: z.looseObject({
    databaseId: z.number().int(),
    login: z.string().min(1).max(100),
    contributionsCollection: z.object({
      contributionCalendar: z.object({ weeks: z.array(z.object({ contributionDays: z.array(z.object({ date: z.iso.date(), contributionCount: count })) })) }),
    }),
  }),
});

export function parseProfile(data: unknown, now: Date) {
  const { viewer } = viewerSchema.parse(data);
  return {
    githubId: String(viewer.databaseId),
    login: viewer.login,
    days: viewer.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
    months: trendMonths(now).map((month, i) => ({ month, ...monthSchema.parse(viewer[`m${i}`]) })),
  };
}

const repositoriesSchema = z.object({
  viewer: z.object({
    repositories: z.object({
      pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
      nodes: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          nameWithOwner: z.string(),
          url: z.url({ protocol: /^https$/ }),
          description: z.string().nullable(),
          stargazerCount: count,
          isFork: z.boolean(),
          isArchived: z.boolean(),
          pushedAt: z.string().nullable(),
          primaryLanguage: z.object({ name: z.string() }).nullable(),
          languages: z.object({ edges: z.array(z.object({ size: count, node: z.object({ name: z.string() }) })) }),
        }),
      ),
    }),
  }),
});

export interface SyncedRepository {
  githubId: string;
  name: string;
  fullName: string;
  url: string;
  description: string | null;
  primaryLanguage: string | null;
  languages: LanguageBytes[];
  stars: number;
  isFork: boolean;
  isArchived: boolean;
  pushedAt: Date | null;
}

export function parseRepositories(data: unknown): { repositories: SyncedRepository[]; next: string | null } {
  const { nodes, pageInfo } = repositoriesSchema.parse(data).viewer.repositories;
  return {
    next: pageInfo.hasNextPage ? pageInfo.endCursor : null,
    repositories: nodes.map((r) => ({
      githubId: r.id,
      name: r.name,
      fullName: r.nameWithOwner,
      url: r.url,
      description: r.description,
      primaryLanguage: r.primaryLanguage?.name ?? null,
      languages: r.languages.edges.map((e) => ({ name: e.node.name, bytes: e.size })),
      stars: r.stargazerCount,
      isFork: r.isFork,
      isArchived: r.isArchived,
      pushedAt: r.pushedAt ? new Date(r.pushedAt) : null,
    })),
  };
}

// ─── Page maths ─────────────────────────────────────────────────────────────

export interface LanguageBytes {
  name: string;
  bytes: number;
}

export const languageListSchema = z.array(z.object({ name: z.string(), bytes: count })).catch([]);

/** Share of code per language (0–100), biggest first; everything past `max` becomes "Other". */
export function languageShares(repositories: { isFork: boolean; languages: LanguageBytes[] }[], max = 6): { name: string; percent: number }[] {
  const totals = new Map<string, number>();
  for (const repo of repositories) {
    if (repo.isFork) continue; // other people's code
    for (const l of repo.languages) totals.set(l.name, (totals.get(l.name) ?? 0) + l.bytes);
  }
  const all = [...totals.values()].reduce((a, b) => a + b, 0);
  if (all === 0) return [];
  const sorted = [...totals].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, max);
  const rest = sorted.slice(max).reduce((sum, [, bytes]) => sum + bytes, 0);
  if (rest > 0) top.push(["Other", rest]);
  return top.map(([name, bytes]) => ({ name, percent: Math.round((bytes / all) * 1000) / 10 }));
}

export interface DayCount {
  date: string;
  count: number;
}

/** 0 (none) – 4 (busiest quarter), relative to the busiest day shown. */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((value / max) * 4))) as 1 | 2 | 3 | 4;
}

/** Columns of Sunday→Saturday for the 53 weeks ending `today`; null = outside the range. */
export function heatmapWeeks(days: DayCount[], today: string): (DayCount | null)[][] {
  const counts = new Map(days.map((d) => [d.date, d.count]));
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const start = addDays(today, -(52 * 7 + weekday));
  return Array.from({ length: 53 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      return date > today ? null : { date, count: counts.get(date) ?? 0 };
    }),
  );
}
