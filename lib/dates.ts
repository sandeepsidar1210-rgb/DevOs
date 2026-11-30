/**
 * Calendar-day helpers. DevOS stores day-level data (activity, goals,
 * solved dates) in Postgres `DATE` columns, which Prisma returns as
 * `Date` objects at UTC midnight. We exchange them with the UI as
 * `YYYY-MM-DD` strings, which are plain, serialisable and unambiguous.
 *
 * Since Milestone 5, "today" is computed in the USER's time zone
 * (`todayKey(timeZone)`), so a day starts at the user's local midnight.
 * Stored DATE values are calendar days and need no conversion.
 */

/** `Date` → `YYYY-MM-DD` (UTC). */
export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` → `Date` at UTC midnight (what a Postgres DATE column expects). */
export function fromDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

/** Whether a string is a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = fromDateKey(value);
  return !Number.isNaN(d.getTime()) && toDateKey(d) === value;
}

/** Whether `timeZone` is an IANA zone this runtime knows (e.g. "Asia/Kolkata"). */
export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== "string" || timeZone.length === 0 || timeZone.length > 64) return false;
  if (validZones.has(timeZone)) return true;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    validZones.add(timeZone); // only VALID zones are cached: a bounded set (~600)
    return true;
  } catch {
    return false;
  }
}
const validZones = new Set<string>();

/**
 * Today's date key in `timeZone` (default UTC). Pass `now` for tests.
 * Example: at 2026-11-28T20:00Z it's already the 29th in Asia/Kolkata (UTC+5:30).
 * An unknown zone falls back to UTC rather than throwing.
 */
export function todayKey(timeZone: string = "UTC", now: Date = new Date()): string {
  return dateKeyInZone(now, timeZone);
}

/**
 * The calendar day an instant falls on in `timeZone`, e.g. a project's
 * `updatedAt` → the user's local day. Unknown zones fall back to UTC.
 */
export function dateKeyInZone(instant: Date | string, timeZone: string): string {
  const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return dayFormatter(zone).format(date);
}

// Creating an Intl.DateTimeFormat is expensive; keep one per zone (a few at most per process).
const dayFormatters = new Map<string, Intl.DateTimeFormat>();
const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function dayFormatter(zone: string): Intl.DateTimeFormat {
  let f = dayFormatters.get(zone);
  // en-CA formats as YYYY-MM-DD.
  if (!f) dayFormatters.set(zone, (f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })));
  return f;
}

function partsFormatter(zone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(zone, f);
  }
  return f;
}

/** Minutes `timeZone` is ahead of UTC at `instant` (Asia/Kolkata → 330). */
function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = partsFormatter(timeZone).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/**
 * The instant local midnight starts `key` in `timeZone`, for comparing
 * TIMESTAMP columns (e.g. task `completedAt`) against the user's days.
 * Example: 2026-11-28 in Asia/Kolkata starts at 2026-11-27T18:30:00Z.
 * Handles DST: the offset is re-checked at the candidate instant.
 */
export function startOfDayInZone(key: string, timeZone: string): Date {
  const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const utcMidnight = fromDateKey(key).getTime();
  let result = utcMidnight - zoneOffsetMinutes(new Date(utcMidnight), zone) * 60_000;
  // A DST change between UTC midnight and local midnight shifts the offset; correct once.
  result = utcMidnight - zoneOffsetMinutes(new Date(result), zone) * 60_000;
  return new Date(result);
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

/** The `days` calendar days ending on `end` (inclusive), as `{ start, end }`. */
export function lastNDays(end: string, days: number): { start: string; end: string } {
  return { start: addDays(end, -(days - 1)), end };
}
