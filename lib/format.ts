/**
 * Formatting helpers. Pure functions with explicit inputs (no `Date.now()`)
 * so they render identically on server and client and are easy to test.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole calendar days from `iso` to `reference` (positive when `iso` is earlier). */
export function daysBetween(iso: string, reference: string): number {
  return Math.round((Date.parse(reference.slice(0, 10)) - Date.parse(iso.slice(0, 10))) / DAY_MS);
}

/** True when `iso` falls within the `days` calendar days ending on `reference` (inclusive). */
export function isWithinLastDays(iso: string, reference: string, days: number): boolean {
  const diff = daysBetween(iso, reference);
  return diff >= 0 && diff < days;
}

/** "Today", "Yesterday", "3d ago", "2w ago" relative to `reference`. */
export function formatRelativeDay(iso: string, reference: string): string {
  const days = daysBetween(iso, reference);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

/** 135 → "2h 15m" */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** "2026-11-21" → "Nov 21" (UTC, so server and client agree). */
export function formatShortDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate.slice(0, 10)}T00:00:00Z`),
  );
}

/** "2026-11-21" → "Sat" */
export function formatWeekday(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${isoDate.slice(0, 10)}T00:00:00Z`),
  );
}
