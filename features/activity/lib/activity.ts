import { z } from "zod";
import { isDateKey } from "@/lib/dates";
import { formatMinutes, formatShortDate } from "@/lib/format";
import type { ActivityCategoryKey } from "@/features/dashboard/lib/metrics";

/**
 * Pure rules for coding-time logging (M5 checkpoint 5c). No database access
 * here: the Server Actions call these, the form uses the same schema for
 * instant feedback, and everything is unit-tested on its own.
 *
 * The per-entry limits mirror the CHECK constraints from migration
 * 20261128120000 (minutes 1–1440, note ≤ 280). The per-DAY limits (entries,
 * total minutes) can't be CHECK constraints, so the actions enforce them in a
 * serializable transaction using `checkDayRoom`.
 */

export const ACTIVITY_LIMITS = {
  /** Per user, per calendar day. */
  entriesPerDay: 50,
  /** Per user, per calendar day, summed over all entries. */
  minutesPerDay: 1440,
  /** One entry (DB CHECK: 1–1440). */
  entryMinutesMax: 1440,
  /** DB CHECK: char_length(note) <= 280. */
  noteMax: 280,
  /** Max length of a project id we accept from the client (cuids are 25). */
  idMax: 64,
  /** Earliest loggable date (same rule as DSA). */
  earliestDate: "2000-01-01",
} as const;

export const ACTIVITY_CATEGORIES = ["projects", "dsa", "learning"] as const satisfies readonly ActivityCategoryKey[];

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategoryKey, string> = {
  projects: "Projects",
  dsa: "DSA",
  learning: "Learning",
};

/** Optional text: trimmed; missing, null or blank → null. */
function optionalText(max: number, tooLong: string, notText: string) {
  return z
    .string({ error: notText })
    .trim()
    .max(max, tooLong)
    .nullish()
    .transform((value) => (value ? value : null));
}

/**
 * Log/edit input (untrusted → validated). Unknown keys such as `userId` or
 * `source` are stripped: the owner comes from the session and every entry
 * logged here is MANUAL.
 *
 * Note length: JS counts UTF-16 code units, Postgres `char_length` counts
 * code points, so an emoji counts 2 here and 1 there. The check here is never
 * looser than the database's.
 */
export const activityInputSchema = z.object({
  date: z.string({ error: "Pick a date." }).refine(isDateKey, "Pick a valid date."),
  category: z.enum(ACTIVITY_CATEGORIES, { error: "Pick a category." }),
  minutes: z
    .number({ error: "Enter how long you worked." })
    .int("Use whole minutes.")
    .min(1, "Log at least 1 minute.")
    .max(ACTIVITY_LIMITS.entryMinutesMax, "One entry can't be longer than a day."),
  note: optionalText(ACTIVITY_LIMITS.noteMax, `Keep the note under ${ACTIVITY_LIMITS.noteMax} characters.`, "The note must be text."),
  projectId: optionalText(ACTIVITY_LIMITS.idMax, "Pick one of your projects.", "Pick one of your projects."),
});

export type ActivityInput = z.output<typeof activityInputSchema>;

/** Entries can't be in the future (in the user's time zone) or absurdly old. */
export function isLoggableActivityDate(date: string, today: string): boolean {
  return isDateKey(date) && date >= ACTIVITY_LIMITS.earliestDate && date <= today;
}

// ─── Duration (the form asks for hours + minutes) ──────────────────────────

/** A non-negative whole number from a form field; "" (or only spaces) is 0, anything else invalid is NaN. */
function wholeNumber(value: string | number): number {
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : Number.NaN;
  const text = value.trim();
  if (text === "") return 0;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/**
 * Hours + minutes fields → total minutes. Returns NaN if a part isn't a
 * non-negative whole number or minutes exceed 59, so the schema reports
 * "Enter how long you worked." instead of silently accepting "2h −30m".
 * Range (1–1440) is the schema's job.
 */
export function durationToMinutes(hours: string | number, minutes: string | number): number {
  const h = wholeNumber(hours);
  const m = wholeNumber(minutes);
  if (Number.isNaN(h) || Number.isNaN(m) || m > 59) return Number.NaN;
  return h * 60 + m;
}

/** Total minutes → the hours + minutes fields (for editing). */
export function splitMinutes(total: number): { hours: number; minutes: number } {
  const whole = Math.max(0, Math.round(total));
  return { hours: Math.floor(whole / 60), minutes: whole % 60 };
}

// ─── Daily caps ─────────────────────────────────────────────────────────────

/** What the user has already logged on one day. For an edit, measure the day WITHOUT the entry being edited. */
export interface DayUsage {
  entries: number;
  minutes: number;
}

export type DayRoom = { ok: true } | { ok: false; field: "minutes" | null; message: string };

/** Minutes still loggable on a day with this usage (never negative). */
export function remainingMinutes(usage: DayUsage): number {
  return Math.max(0, ACTIVITY_LIMITS.minutesPerDay - usage.minutes);
}

/**
 * Does one more entry of `minutes` fit on `date`? Checks the entries-per-day
 * cap first, then the total-minutes cap. Messages name the day and say how
 * much room is left, so the user knows what to change.
 */
export function checkDayRoom(date: string, usage: DayUsage, minutes: number): DayRoom {
  const day = formatShortDate(date);
  if (usage.entries >= ACTIVITY_LIMITS.entriesPerDay) {
    return { ok: false, field: null, message: `You can log up to ${ACTIVITY_LIMITS.entriesPerDay} entries per day, and ${day} already has ${usage.entries}.` };
  }
  const room = remainingMinutes(usage);
  if (minutes > room) {
    const message =
      room === 0
        ? `${day} already has ${formatMinutes(usage.minutes)} logged, so no more time fits that day.`
        : `You've already logged ${formatMinutes(usage.minutes)} on ${day}; at most ${formatMinutes(room)} more fits.`;
    return { ok: false, field: "minutes", message };
  }
  return { ok: true };
}

// ─── Chart ──────────────────────────────────────────────────────────────────

const HOUR_STEPS = [1, 2, 3, 4, 6, 8, 12] as const;
const MIN_AXIS_HOURS = 4;
const MAX_TICK_INTERVALS = 4;

/**
 * Y-axis ticks (in minutes, on whole hours) that cover the tallest bar with
 * at most 5 labels. Up to 4h this is the original 0/1/2/3/4h axis; a 24h day
 * gets 0/6/12/18/24h.
 */
export function yAxisTicks(maxMinutes: number): number[] {
  const tallest = Number.isFinite(maxMinutes) ? Math.max(0, maxMinutes) : 0;
  const hours = Math.max(MIN_AXIS_HOURS, Math.ceil(tallest / 60));
  const step = HOUR_STEPS.find((s) => Math.ceil(hours / s) <= MAX_TICK_INTERVALS) ?? 24;
  const intervals = Math.ceil(hours / step);
  return Array.from({ length: intervals + 1 }, (_, i) => i * step * 60);
}
