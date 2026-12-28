/**
 * DevOS's own rate limits (M10), on top of Better Auth's limits for /api/auth/*.
 * Counted per user in Postgres (lib/server/rate-limit.ts), so they hold across
 * every server instance. These are burst limits: the mentor's DAILY quota is
 * still `mentor_usage`, and GitHub keeps its one-minute sync cooldown.
 */
export interface RateRule {
  /** Requests allowed per window. */
  max: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

export const RATE_RULES = {
  /** Chat messages and weekly insights together: each one costs a Claude call. */
  mentor: { max: 6, windowSeconds: 60 },
  /** Manual or automatic GitHub syncs: each one is several GitHub API calls. */
  githubRead: { max: 40, windowSeconds: 60 },
  dsaSync: { max: 20, windowSeconds: 60 * 60 },
  dsaProfile: { max: 12, windowSeconds: 60 * 60 },
  githubSync: { max: 10, windowSeconds: 60 * 60 },
  /** The one-time localStorage import: large writes. */
  browserImport: { max: 5, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateRule>;

export type RateRuleName = keyof typeof RATE_RULES;

/** Keys live in the same table as Better Auth's (which start with an IP or path), so ours get a prefix. */
export const rateKey = (rule: RateRuleName, subject: string) => `app:${rule}:${subject}`;

export const rateLimitedMessage = (retryAfterSeconds: number) =>
  `Too many requests. Try again in ${retryAfterSeconds < 60 ? `${retryAfterSeconds} seconds` : `${Math.ceil(retryAfterSeconds / 60)} minutes`}.`;

/** Better Auth's limits for its own endpoints, per IP. Stricter than its defaults on sign-in and sign-up. */
export const AUTH_RATE_LIMIT = {
  window: 60,
  max: 100,
  customRules: {
    "/sign-in/email": { window: 60, max: 5 },
    "/sign-up/email": { window: 60 * 60, max: 5 },
    "/sign-in/social": { window: 60, max: 10 },
    "/link-social": { window: 60, max: 10 },
  },
} as const;
