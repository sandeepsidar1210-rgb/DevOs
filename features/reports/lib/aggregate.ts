import { addDays, fromDateKey } from "@/lib/dates";
import type { ReportPeriod, ReportsData } from "../types";

/**
 * Pure report maths: the user's rows → totals per week and month. Days are
 * `YYYY-MM-DD` in the user's time zone. Nothing after `today` counts (a goal
 * planned for tomorrow isn't missed yet).
 */

export const REPORT_WEEKS = 12;
export const REPORT_MONTHS = 6;

export interface ReportRows {
  activity: { date: string; minutes: number }[];
  /** Solved attempts; a problem counts once per period. */
  solved: { date: string; problemId: string }[];
  /** Days on which a task was completed (one item per task). */
  tasks: string[];
  goals: { date: string; completed: boolean }[];
}

/** The Monday of the week `key` is in. */
export function weekStart(key: string): string {
  return addDays(key, -((fromDateKey(key).getUTCDay() + 6) % 7));
}

export function monthStart(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

/** First day of the month `months` away from `key`'s month. */
export function addMonths(key: string, months: number): string {
  const d = fromDateKey(monthStart(key));
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** The oldest day any report period includes. */
export function reportsSince(today: string): string {
  const oldest = [addDays(weekStart(today), -7 * (REPORT_WEEKS - 1)), addMonths(today, -(REPORT_MONTHS - 1))];
  return oldest.sort()[0];
}

function buildPeriods(starts: string[], startOf: (key: string) => string, rows: ReportRows, today: string): ReportPeriod[] {
  const periods = new Map<string, ReportPeriod>(
    starts.map((start) => [start, { start, codingMinutes: 0, problemsSolved: 0, tasksCompleted: 0, goalsCompleted: 0, goalsSet: 0 }]),
  );
  const at = (date: string) => (date <= today ? periods.get(startOf(date)) : undefined);

  for (const r of rows.activity) {
    const p = at(r.date);
    if (p) p.codingMinutes += r.minutes;
  }
  const counted = new Set<string>();
  for (const r of rows.solved) {
    const p = at(r.date);
    const key = `${p?.start}:${r.problemId}`;
    if (!p || counted.has(key)) continue;
    counted.add(key);
    p.problemsSolved += 1;
  }
  for (const date of rows.tasks) {
    const p = at(date);
    if (p) p.tasksCompleted += 1;
  }
  for (const g of rows.goals) {
    const p = at(g.date);
    if (!p) continue;
    p.goalsSet += 1;
    if (g.completed) p.goalsCompleted += 1;
  }
  return [...periods.values()];
}

/** Oldest period first; the last one is the current week / month. */
export function buildReports(rows: ReportRows, today: string): ReportsData {
  const weeks = Array.from({ length: REPORT_WEEKS }, (_, i) => addDays(weekStart(today), -7 * (REPORT_WEEKS - 1 - i)));
  const months = Array.from({ length: REPORT_MONTHS }, (_, i) => addMonths(today, -(REPORT_MONTHS - 1 - i)));
  return { weekly: buildPeriods(weeks, weekStart, rows, today), monthly: buildPeriods(months, monthStart, rows, today) };
}

/** A `?month=YYYY-MM` param → that month's first day; anything invalid or in the future → this month. */
export function resolveMonth(param: unknown, today: string): string {
  if (typeof param !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(param)) return monthStart(today);
  const start = `${param}-01`;
  return start >= "2000-01-01" && start <= today ? start : monthStart(today);
}

const CSV_HEADER = "Period,Starts,Coding minutes,Problems solved,Tasks completed,Goals completed,Goals set";

/** Spreadsheet export. Only numbers and dates, so nothing needs escaping. */
export function reportsToCsv(data: ReportsData): string {
  const lines = (label: string, periods: ReportPeriod[]) =>
    [...periods].reverse().map((p) => [label, p.start, p.codingMinutes, p.problemsSolved, p.tasksCompleted, p.goalsCompleted, p.goalsSet].join(","));
  return [CSV_HEADER, ...lines("Week", data.weekly), ...lines("Month", data.monthly)].join("\r\n") + "\r\n";
}
