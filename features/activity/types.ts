import type { ActivityCategoryKey } from "@/features/dashboard/lib/metrics";

/**
 * Domain types for coding-time logging (M5 checkpoint 5c): the plain,
 * serialisable shapes the UI receives. `data/queries.ts` builds them.
 */

export interface ActivityEntry {
  id: string;
  /** `YYYY-MM-DD` (a calendar day, no time zone conversion needed). */
  date: string;
  category: ActivityCategoryKey;
  minutes: number;
  note: string | null;
  /** The linked project (always one of the user's own), or null. */
  project: { id: string; name: string } | null;
  /** Only MANUAL entries can be edited or deleted; GitHub-synced ones (M7) are read-only. */
  editable: boolean;
}

/** A project the user can link time to. */
export interface ProjectOption {
  id: string;
  name: string;
}
