import { isValidTimeZone } from "@/lib/dates";

/**
 * Options for the time-zone picker.
 *
 * `Intl.supportedValuesOf("timeZone")` returns CANONICAL ICU names, some of
 * which are legacy (Node lists "Asia/Calcutta", browsers usually report
 * "Asia/Kolkata") and it omits "UTC". Both spellings are valid IANA names
 * and compute identical times; we show the modern one.
 */
const MODERN_NAMES: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Rangoon": "Asia/Yangon",
  "Europe/Kiev": "Europe/Kyiv",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Enderbury": "Pacific/Kanton",
  "America/Godthab": "America/Nuuk",
};

/**
 * Sorted, de-duplicated zone names: the runtime's list (modernised), plus
 * UTC and any `extra` zones (the saved one, the browser's), so the current
 * value is always selectable. Invalid extras are ignored.
 */
export function timeZoneOptions(available: readonly string[], extra: readonly (string | null | undefined)[] = []): string[] {
  const names = new Set<string>(["UTC"]);
  for (const zone of available) names.add(MODERN_NAMES[zone] ?? zone);
  for (const zone of extra) if (zone && isValidTimeZone(zone)) names.add(zone);
  return [...names].filter(isValidTimeZone).sort((a, b) => (a === "UTC" ? -1 : b === "UTC" ? 1 : a.localeCompare(b)));
}

/** The runtime's zone list (empty if the runtime can't list them). */
export function runtimeTimeZones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [];
  }
}

/** "Asia/Kolkata" → "Asia/Kolkata (UTC+05:30)" at `now`. */
export function timeZoneLabel(timeZone: string, now: Date = new Date()): string {
  if (timeZone === "UTC") return "UTC";
  const name = timeZone.replaceAll("_", " ");
  try {
    const offset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")?.value;
    // "GMT+05:30" → "UTC+05:30"; plain "GMT" → "UTC".
    return offset ? `${name} (${offset === "GMT" ? "UTC" : offset.replace("GMT", "UTC")})` : name;
  } catch {
    return name;
  }
}
