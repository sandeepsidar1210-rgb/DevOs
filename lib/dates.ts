/**
 * Calendar-day helpers. DevOS stores day-level data (activity, goals,
 * solved dates) in Postgres `DATE` columns, which Prisma returns as
 * `Date` objects at UTC midnight. We exchange them with the UI as
 * `YYYY-MM-DD` strings, which are plain, serialisable and unambiguous.
 *
 * All "today" logic uses UTC for now; per-user time zones are a planned
 * improvement (ARCHITECTURE §9).
 */

/** `Date` → `YYYY-MM-DD` (UTC). */
export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` → `Date` at UTC midnight (what a Postgres DATE column expects). */
export function fromDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

/** Today's date key in UTC. Pass `now` for deterministic tests. */
export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/** Shift a date key by whole days (negative = past). */
export function addDays(key: string, days: number): string {
  const d = fromDateKey(key);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateKey(d);
}

/** Inclusive list of date keys from `start` to `end`. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  for (let k = start; k <= end; k = addDays(k, 1)) out.push(k);
  return out;
}
