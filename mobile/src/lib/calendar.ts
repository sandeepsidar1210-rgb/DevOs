// Treat Postgres DATE values as calendar keys, even across DST or travel.
export function shift(date: string, offset: number) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export function label(date: string, format: "day" | "long" | "month" = "long") {
  const options: Intl.DateTimeFormatOptions = format === "day" ? { weekday: "short" }
    : format === "month" ? { month: "long" } : { month: "short", day: "numeric", year: "numeric" };
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...options });
}

export function duration(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? h + "h" + (m ? " " + m + "m" : "") : m + "m";
}

type Day = { date: string; minutes: number };
export const sum = (days: Day[]) => days.reduce((total, day) => total + day.minutes, 0);
export function totals(days: Day[]) {
  const end = days[days.length - 1];
  return {
    daily: end?.minutes ?? 0,
    weekly: sum(days.slice(-7)),
    monthly: sum(days.filter(day => day.date.slice(0, 7) === end.date.slice(0, 7))),
  };
}

// Columns run Monday through Sunday. Empty cells are outside the returned period.
export function weeks<T extends { date: string }>(days: T[]) {
  if (!days.length) return [];
  const pad = (new Date(days[0].date + "T00:00:00Z").getUTCDay() + 6) % 7;
  const cells: (T | null)[] = [...Array(pad).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
