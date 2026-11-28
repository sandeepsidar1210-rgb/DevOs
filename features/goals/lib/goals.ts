import { z } from "zod";
import { addDays, isDateKey } from "@/lib/dates";
import { formatShortDate, formatWeekday } from "@/lib/format";
import type { GoalCategory } from "@/features/dashboard/types";

/**
 * Pure goal-planning rules (M5 checkpoint 5a). No database access here:
 * Server Actions call these, and they are unit-tested on their own.
 */

export const GOAL_CATEGORIES = ["DSA", "Project", "Learning", "Career"] as const satisfies readonly GoalCategory[];
export const GOAL_TITLE_MAX = 200;
/** Per user, per day. Protects against runaway or abusive input. */
export const MAX_GOALS_PER_DAY = 50;

/** Create/edit form + Server Action input (untrusted → validated). */
export const goalInputSchema = z.object({
  title: z
    .string({ error: "Enter a goal." })
    .trim()
    .min(1, "Enter a goal.")
    .max(GOAL_TITLE_MAX, `Keep it under ${GOAL_TITLE_MAX} characters.`),
  category: z.enum(GOAL_CATEGORIES, { error: "Pick a category." }),
  date: z.string().refine(isDateKey, "Pick a valid date."),
});

export type GoalInput = z.output<typeof goalInputSchema>;

/** Editing changes the title and category; a goal stays on its day. */
export const goalUpdateSchema = goalInputSchema.pick({ title: true, category: true });

/** Carry-over input: the day to copy INTO (from the day before it). */
export const carryOverInputSchema = z.object({ date: z.string().refine(isDateKey, "Pick a valid date.") });

/** How far from today goals can be planned or browsed, in days (either direction). */
export const PLANNING_WINDOW_DAYS = 366;

/** Whether `date` is within the planning window around `today` (both YYYY-MM-DD). */
export function isPlannableDate(date: string, today: string): boolean {
  return isDateKey(date) && date >= addDays(today, -PLANNING_WINDOW_DAYS) && date <= addDays(today, PLANNING_WINDOW_DAYS);
}

/** The day the planner shows: a valid `?day=` param within the window, else today. */
export function resolvePlannerDay(param: unknown, today: string): string {
  return typeof param === "string" && isPlannableDate(param, today) ? param : today;
}

/** Reorder input: the day and its goal ids in the new order. */
export const reorderInputSchema = z.object({
  date: z.string().refine(isDateKey, "Pick a valid date."),
  ids: z.array(z.string().min(1).max(64)).max(MAX_GOALS_PER_DAY),
});

/**
 * A reorder is valid only if `requested` is EXACTLY the set of goal ids the
 * user has on that day (same ids, no extras, no duplicates, none missing).
 * This is the ownership check: an id from another user or another day makes
 * the whole request invalid. Returns the new positions, or null if invalid.
 */
export function planReorder(currentIds: string[], requested: string[]): { id: string; position: number }[] | null {
  if (requested.length !== currentIds.length) return null;
  const current = new Set(currentIds);
  const seen = new Set<string>();
  for (const id of requested) {
    if (!current.has(id) || seen.has(id)) return null;
    seen.add(id);
  }
  return requested.map((id, position) => ({ id, position }));
}

export interface CarryOverCandidate {
  title: string;
  category: GoalCategory;
  completed: boolean;
}

/**
 * Which of yesterday's goals to copy to today:
 * - only unfinished ones,
 * - skipping any whose title (case-insensitive) already exists today, so
 *   running carry-over twice doesn't duplicate,
 * - never exceeding the daily cap.
 * Originals stay on their day as history.
 */
export function planCarryOver(
  previousDay: CarryOverCandidate[],
  targetDay: { title: string }[],
  cap: number = MAX_GOALS_PER_DAY,
): { title: string; category: GoalCategory }[] {
  const existing = new Set(targetDay.map((g) => g.title.trim().toLowerCase()));
  const room = Math.max(0, cap - targetDay.length);
  const out: { title: string; category: GoalCategory }[] = [];
  for (const goal of previousDay) {
    if (out.length >= room) break;
    const key = goal.title.trim().toLowerCase();
    if (goal.completed || existing.has(key)) continue;
    existing.add(key);
    out.push({ title: goal.title.trim(), category: goal.category });
  }
  return out;
}

/** Move one item up or down (for keyboard-accessible reordering). Returns a new array. */
export function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** "Today", "Yesterday", "Tomorrow", or "Wed, Nov 25" for `date` relative to `today`. */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return `${formatWeekday(date)}, ${formatShortDate(date)}`;
}
