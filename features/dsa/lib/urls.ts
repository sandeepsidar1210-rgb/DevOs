import type { Platform } from "../types";

/**
 * Problem identity for the shared catalog: (platform, slug).
 * Pure functions, unit-tested; used by the DSA Server Actions and the seed.
 */

/**
 * Title → slug. This EXACT rule created the existing catalog slugs (seed),
 * so logging "3Sum" by title finds the existing "3sum" row. Don't change it
 * without migrating catalog slugs.
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const SLUG_MAX = 120;
export const URL_MAX = 500;

/** Domains a problem link may point to, per platform (M5b decision D). Subdomains allowed. */
export const PLATFORM_DOMAINS: Record<Platform, readonly string[]> = {
  LeetCode: ["leetcode.com", "leetcode.cn"],
  Codeforces: ["codeforces.com"],
  GeeksforGeeks: ["geeksforgeeks.org"],
  HackerRank: ["hackerrank.com"],
};

function onDomain(host: string, domains: readonly string[]): boolean {
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Where each platform keeps the problem id in its URL path. */
const SLUG_PATTERNS: Record<Platform, (path: string) => string | null> = {
  LeetCode: (path) => path.match(/^\/problems\/([^/]+)/)?.[1] ?? null,
  GeeksforGeeks: (path) => path.match(/^\/problems\/([^/]+)/)?.[1] ?? null,
  HackerRank: (path) => path.match(/\/challenges\/([^/]+)/)?.[1] ?? null,
  // /problemset/problem/1352/A, /contest/1352/problem/A, /gym/102222/problem/B → "1352a"
  Codeforces: (path) => {
    const m = path.match(/^\/(?:problemset\/problem|contest|gym)\/(\d+)\/(?:problem\/)?([A-Za-z]\d?)(?:\/|$)/);
    return m ? `${m[1]}${m[2]}` : null;
  },
};

export type ParsedProblemUrl = { ok: true; url: string; slug: string | null } | { ok: false; error: string };

/**
 * Validate a pasted problem link for `platform` and extract its slug.
 * - http(s) only (no javascript:, data:, …), at most URL_MAX characters
 *   (as typed AND after normalisation, which is what gets stored),
 * - host must be the platform's own domain,
 * - slug is null when the path doesn't identify a problem (the title is used then).
 * The returned URL is normalised (no credentials, no fragment).
 */
export function parseProblemUrl(raw: string, platform: Platform): ParsedProblemUrl {
  const input = raw.trim();
  if (input.length > URL_MAX) return { ok: false, error: `Keep the link under ${URL_MAX} characters.` };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, error: "Enter a full link, starting with https://" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only http(s) links are allowed." };
  if (url.username || url.password) return { ok: false, error: "Links can't contain a username or password." };
  if (!onDomain(url.hostname.toLowerCase(), PLATFORM_DOMAINS[platform])) {
    return { ok: false, error: `That isn't a ${platform} link.` };
  }
  url.hash = "";
  // Normalising percent-encodes characters (é → %C3%A9), which can make a link
  // longer than it looked: check the length of what would actually be stored.
  if (url.toString().length > URL_MAX) return { ok: false, error: `Keep the link under ${URL_MAX} characters.` };
  const pathSlug = SLUG_PATTERNS[platform](url.pathname);
  const slug = pathSlug ? slugify(decodeURIComponentSafe(pathSlug)).slice(0, SLUG_MAX) || null : null;
  return { ok: true, url: url.toString(), slug };
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The catalog slug for a problem: from the link when it has one, else from the title. */
export function problemSlug(title: string, urlSlug: string | null): string {
  return (urlSlug ?? slugify(title)).slice(0, SLUG_MAX);
}

/** The platform a pasted link belongs to (by domain), or null. Used to pre-fill the form. */
export function detectPlatform(raw: string): Platform | null {
  let host: string;
  try {
    host = new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [platform, domains] of Object.entries(PLATFORM_DOMAINS) as [Platform, readonly string[]][]) {
    if (onDomain(host, domains)) return platform;
  }
  return null;
}

/** "two-sum" → "Two Sum": a starting point for the title when a link is pasted (the user can edit it). */
export function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
