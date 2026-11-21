/**
 * Shared settings for SAMPLE DATA (used until the database lands in M3).
 *
 * All sample records are dated relative to this fixed "today" so pages are
 * deterministic: they render the same on server and client, at build time
 * and at request time, and tests don't depend on the real clock.
 */
export const SAMPLE_TODAY = "2026-11-21";

/** True while pages are backed by sample data. Drives the "Sample data" badge. */
export const IS_SAMPLE_DATA = true;
