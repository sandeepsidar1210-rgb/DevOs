import { z } from "zod";
import { isValidTimeZone } from "@/lib/dates";

/**
 * User preferences (M5): time zone + weekly targets.
 * Stored in `user_settings` (one row per user); a missing row means DEFAULTS.
 * The ranges mirror the CHECK constraints in migration 20261128120000.
 */

export interface Preferences {
  timeZone: string;
  targetCodingMinutes: number;
  targetDsaProblems: number;
  targetTasksShipped: number;
  targetLearningSessions: number;
}

/** Same values the dashboard used before M5 (features/dashboard/config.ts). */
export const DEFAULT_PREFERENCES: Preferences = {
  timeZone: "UTC",
  targetCodingMinutes: 20 * 60,
  targetDsaProblems: 15,
  targetTasksShipped: 8,
  targetLearningSessions: 3,
};

export const PREFERENCE_LIMITS = {
  codingHoursMax: 168, // a whole week
  dsaProblemsMax: 500,
  tasksShippedMax: 500,
  learningSessionsMax: 7, // at most one "session day" per day
} as const;

const wholeNumber = (max: number, label: string) =>
  z
    .number({ error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(0, `${label} can't be negative.`)
    .max(max, `${label} can be at most ${max}.`);

/**
 * What the Settings form submits. Coding target is entered in HOURS (0–168,
 * half hours allowed) and stored as minutes.
 */
export const preferencesFormSchema = z.object({
  timeZone: z.string().trim().refine(isValidTimeZone, "Pick a valid time zone."),
  targetCodingHours: z
    .number({ error: "Coding hours must be a number." })
    .min(0, "Coding hours can't be negative.")
    .max(PREFERENCE_LIMITS.codingHoursMax, `Coding hours can be at most ${PREFERENCE_LIMITS.codingHoursMax}.`)
    .refine((h) => Number.isInteger(h * 2), "Use whole or half hours."),
  targetDsaProblems: wholeNumber(PREFERENCE_LIMITS.dsaProblemsMax, "DSA problems"),
  targetTasksShipped: wholeNumber(PREFERENCE_LIMITS.tasksShippedMax, "Tasks shipped"),
  targetLearningSessions: wholeNumber(PREFERENCE_LIMITS.learningSessionsMax, "Learning sessions"),
});

export type PreferencesFormValues = z.input<typeof preferencesFormSchema>;

/** Form values → stored preferences. */
export function toPreferences(values: z.output<typeof preferencesFormSchema>): Preferences {
  return {
    timeZone: values.timeZone,
    targetCodingMinutes: Math.round(values.targetCodingHours * 60),
    targetDsaProblems: values.targetDsaProblems,
    targetTasksShipped: values.targetTasksShipped,
    targetLearningSessions: values.targetLearningSessions,
  };
}

/** A stored row (or none) → effective preferences; an unknown stored zone falls back to UTC. */
export function resolvePreferences(row: Partial<Preferences> | null | undefined): Preferences {
  const merged = { ...DEFAULT_PREFERENCES, ...(row ?? {}) };
  return { ...merged, timeZone: isValidTimeZone(merged.timeZone) ? merged.timeZone : "UTC" };
}
