import { z } from "zod";

export const githubUrl = z.url().refine(value => {
  const url = new URL(value);
  return url.origin === "https://github.com" && !url.username && !url.password;
});
const metric = z.int().nonnegative();
const language = z.object({ name: z.string(), percent: z.number() });
const repository = z.object({
  id: z.string(), name: z.string(), fullName: z.string(), url: githubUrl,
  description: z.string().nullable(), primaryLanguage: z.string().nullable(),
  stars: metric, isFork: z.boolean(), isArchived: z.boolean(), pushedAt: z.iso.datetime().nullable(),
  languages: z.array(language),
});
export const githubSnapshot = z.object({
  today: z.iso.date(), timeZone: z.string(), enabled: z.boolean(), canDisconnect: z.boolean(),
  accountId: z.string().nullable(),
  data: z.object({
    login: z.string(), lastSyncedAt: z.iso.datetime().nullable(),
    repositories: z.array(repository), languages: z.array(language),
    days: z.array(z.object({ date: z.iso.date(), count: metric })),
    months: z.array(z.object({ month: z.iso.date(), commits: metric, pullRequests: metric, issues: metric, reviews: metric })),
    year: metric, week: metric, stars: metric, streak: metric, best: metric,
  }).nullable(),
});

export const githubChange = z.strictObject({ op: z.enum(["sync", "forget"]) });
export const githubRecentQuery = z.strictObject({ repositoryId: z.string().min(1).max(64).optional() });
export const githubFeed = z.array(z.object({
  kind: z.enum(["Commit", "Pull request", "Issue"]), repository: z.string(), title: z.string(),
  url: githubUrl, at: z.iso.datetime({ offset: true }), state: z.string(),
}));
export type GitHubSnapshot = z.infer<typeof githubSnapshot>;
export type GitHubData = NonNullable<GitHubSnapshot["data"]>;
export type Repository = GitHubData["repositories"][number];
export type FeedItem = z.infer<typeof githubFeed>[number];
