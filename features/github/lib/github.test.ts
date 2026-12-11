import { describe, expect, it } from "vitest";
import { heatLevel, heatmapWeeks, isStale, languageShares, parseProfile, parseRepositories, profileQuery, STALE_AFTER_MS, trendMonths } from "./github";

const now = new Date("2026-12-11T10:00:00Z");
const month = { totalCommitContributions: 1, totalPullRequestContributions: 2, totalIssueContributions: 3, totalPullRequestReviewContributions: 4 };
const profile = (extra: object = {}) => ({
  viewer: {
    databaseId: 42,
    login: "octo",
    contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: [{ date: "2026-12-11", contributionCount: 5 }] }] } },
    ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`m${i}`, month])),
    ...extra,
  },
});

describe("sync data", () => {
  it("covers the last 12 months and never asks for the future", () => {
    expect(trendMonths(now)).toHaveLength(12);
    expect(trendMonths(now)[0]).toBe("2026-01-01");
    expect(profileQuery(now)).toContain('from: "2026-12-01T00:00:00.000Z", to: "2026-12-11T10:00:00.000Z"');
    expect(profileQuery(now)).toContain('to: "2026-11-30T23:59:59.000Z"');
  });
  it("is read-only", () => expect(profileQuery(now)).not.toMatch(/mutation/i));
  it("parses a profile", () => {
    const p = parseProfile(profile(), now);
    expect(p).toMatchObject({ githubId: "42", login: "octo", days: [{ date: "2026-12-11", count: 5 }] });
    expect(p.months[11]).toEqual({ month: "2026-12-01", commits: 1, pullRequests: 2, issues: 3, reviews: 4 });
  });
  it("rejects unexpected responses", () => {
    expect(() => parseProfile(null, now)).toThrow();
    expect(() => parseProfile(profile({ m3: undefined }), now)).toThrow();
    const node = { id: "R1", name: "a", nameWithOwner: "octo/a", url: "javascript:alert(1)", description: null, stargazerCount: 0, isFork: false, isArchived: false, pushedAt: null, primaryLanguage: null, languages: { edges: [] } };
    expect(() => parseRepositories({ viewer: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [node] } } })).toThrow();
  });
  it("goes stale after six hours, or if never synced", () => {
    expect(isStale(null, now)).toBe(true);
    expect(isStale(new Date(now.getTime() - STALE_AFTER_MS + 1), now)).toBe(false);
    expect(isStale(new Date(now.getTime() - STALE_AFTER_MS), now)).toBe(true);
  });
});

describe("page maths", () => {
  it("language shares ignore forks and group the rest", () => {
    const repo = (isFork: boolean, name: string, bytes: number) => ({ isFork, languages: [{ name, bytes }] });
    expect(languageShares([repo(false, "TS", 60), repo(false, "CSS", 30), repo(false, "C", 10), repo(true, "Java", 999)], 2)).toEqual([
      { name: "TS", percent: 60 },
      { name: "CSS", percent: 30 },
      { name: "Other", percent: 10 },
    ]);
    expect(languageShares([])).toEqual([]);
  });
  it("heatmap ends today, in Sunday-first weeks", () => {
    const weeks = heatmapWeeks([{ date: "2026-12-11", count: 3 }], "2026-12-11"); // Friday
    expect(weeks).toHaveLength(53);
    expect(weeks[52][5]).toEqual({ date: "2026-12-11", count: 3 });
    expect(weeks[52][6]).toBeNull();
    expect(new Date(`${weeks[0][0]!.date}T00:00:00Z`).getUTCDay()).toBe(0);
  });
  it("heat levels", () => expect([0, 1, 5, 10].map((n) => heatLevel(n, 10))).toEqual([0, 1, 2, 4]));
});
