import { addDays, dateRange } from "@/lib/dates";
import type { ActivityDay } from "../types";

/**
 * Pure dashboard calculations over activity rows. The database returns
 * per-day, per-category minute totals; everything else is derived here so
 * it can be unit-tested without a database.
 */

export type ActivityCategoryKey = keyof Omit<ActivityDay, "date">;

export interface ActivityRow {
  date: string; // YYYY-MM-DD
  category: ActivityCategoryKey;
  minutes: number;
}

export const totalMinutes = (d: ActivityDay) => d.projects + d.dsa + d.learning;

/** One entry per day in [start, end], zero-filled, oldest first. */
export function buildActivityDays(rows: ActivityRow[], start: string, end: string): ActivityDay[] {
  const byDate = new Map<string, ActivityDay>(dateRange(start, end).map((date) => [date, { date, projects: 0, dsa: 0, learning: 0 }]));
  for (const row of rows) {
    const day = byDate.get(row.date);
    if (day) day[row.category] += row.minutes;
  }
  return [...byDate.values()];
}

/**
 * Consecutive days with any activity, ending today. If nothing is logged
 * *yet* today, the streak still counts up to yesterday (it isn't broken
 * until the day is over).
 */
export function currentStreak(activeDates: Set<string>, today: string): number {
  let day = activeDates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (activeDates.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** Longest run of consecutive active days in the whole history. */
export function bestStreak(activeDates: Set<string>): number {
  let best = 0;
  for (const date of activeDates) {
    if (activeDates.has(addDays(date, -1))) continue; // not the start of a run
    let length = 1;
    while (activeDates.has(addDays(date, length))) length += 1;
    best = Math.max(best, length);
  }
  return best;
}

/** "18.5h" — one decimal, trailing ".0" dropped. */
export function formatHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}
