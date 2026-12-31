import { z } from "zod";
import { isDateKey } from "@/lib/dates";
import { attemptOutcomes, difficulties, platforms, type Platform } from "../types";
import { parseProblemUrl, URL_MAX } from "./urls";

/**
 * Input rules for DSA logging (M5b). Same schemas in the form (instant
 * feedback) and the Server Actions (untrusted input). The limits mirror the
 * CHECK constraints in migration 20261129120000.
 */

export const DSA_LIMITS = {
  titleMax: 200,
  topicsMax: 10,
  topicMax: 40,
  timeMax: 1440,
  /** Per user, per calendar day. */
  attemptsPerDay: 100,
  /** Per user, in total. */
  problemsPerUser: 5000,
  /** Earliest loggable date. */
  earliestDate: "2000-01-01",
} as const;

/** Trim, collapse inner spaces, drop empties, and de-duplicate case-insensitively (first spelling wins). */
export function normalizeTopics(topics: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    const topic = raw.replace(/\s+/g, " ").trim();
    const key = topic.toLowerCase();
    if (topic && !seen.has(key)) {
      seen.add(key);
      out.push(topic);
    }
  }
  return out;
}

const title = z
  .string({ error: "Enter the problem's title." })
  .trim()
  .min(1, "Enter the problem's title.")
  .max(DSA_LIMITS.titleMax, `Keep the title under ${DSA_LIMITS.titleMax} characters.`);

const topics = z
  .array(z.string({ error: "Topics must be text." }).max(200), { error: "Topics must be a list." })
  .max(50, "Too many topics.")
  .transform(normalizeTopics)
  .pipe(
    z
      .array(z.string().max(DSA_LIMITS.topicMax, `Keep each topic under ${DSA_LIMITS.topicMax} characters.`))
      .max(DSA_LIMITS.topicsMax, `Use at most ${DSA_LIMITS.topicsMax} topics.`),
  );

/** Optional link; "" means none. Checked against the platform separately (see `withUrl`). */
const url = z
  .string({ error: "The link must be text." })
  .trim()
  .max(URL_MAX + 100, `Keep the link under ${URL_MAX} characters.`)
  .optional()
  .default("");

const detailsShape = {
  title,
  difficulty: z.enum([...difficulties, "Unknown"], { error: "Pick a difficulty." }),
  topics,
  url,
};

const attemptShape = {
  date: z.string({ error: "Pick a date." }).refine(isDateKey, "Pick a valid date."),
  timeMinutes: z
    .number({ error: "Enter the minutes as a number." })
    .int("Use whole minutes.")
    .min(0, "Time can't be negative.")
    .max(DSA_LIMITS.timeMax, "That's more than a day."),
  outcome: z.enum(attemptOutcomes, { error: "Pick an outcome." }),
};

/** Validate the link for `platform`; output gains `url: string | null` and `urlSlug`. */
function withUrl<T extends { url: string }>(value: T, platform: Platform, ctx: z.RefinementCtx) {
  if (value.url === "") return { ...value, url: null, urlSlug: null };
  const parsed = parseProblemUrl(value.url, platform);
  if (!parsed.ok) {
    ctx.addIssue({ code: "custom", path: ["url"], message: parsed.error });
    return z.NEVER;
  }
  return { ...value, url: parsed.url, urlSlug: parsed.slug };
}

/** "Log a problem": the problem's details + its first (or next) attempt. */
export const logProblemSchema = z
  .object({ platform: z.enum(platforms, { error: "Pick a platform." }), ...detailsShape, ...attemptShape })
  .transform((v, ctx) => withUrl(v, v.platform, ctx));
export type LogProblemInput = z.output<typeof logProblemSchema>;

/**
 * Editing a problem's details. The platform is part of its identity and can't
 * change, so the action passes the stored platform to check the link.
 */
export const problemDetailsSchema = z.object(detailsShape);
export function parseProblemDetails(raw: unknown, platform: Platform) {
  return problemDetailsSchema.transform((v, ctx) => withUrl(v, platform, ctx)).safeParse(raw);
}
export type ProblemDetailsInput = z.output<typeof problemDetailsSchema>;

/** Adding or editing one attempt. */
export const attemptSchema = z.object(attemptShape);
export type AttemptInput = z.output<typeof attemptSchema>;

/** Attempts can't be in the future (in the user's time zone) or absurdly old. */
export function isLoggableDate(date: string, today: string): boolean {
  return isDateKey(date) && date >= DSA_LIMITS.earliestDate && date <= today;
}
