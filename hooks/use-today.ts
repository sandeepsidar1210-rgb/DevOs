import { useSyncExternalStore } from "react";
import { SAMPLE_TODAY } from "@/lib/sample-data";

const subscribe = () => () => {};

/**
 * Today's date as `YYYY-MM-DD` (UTC, matching how timestamps are stored).
 * The server and hydration render use the fixed sample date, so HTML
 * matches; the browser then switches to the real date. Used for "3d ago"
 * labels now that records carry real timestamps.
 */
export function useToday(): string {
  return useSyncExternalStore(
    subscribe,
    () => new Date().toISOString().slice(0, 10),
    () => SAMPLE_TODAY,
  );
}
