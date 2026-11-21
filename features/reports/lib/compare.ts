/**
 * Percentage change from `previous` to `current`, rounded.
 * Returns `null` when there's no meaningful baseline (previous is 0),
 * so the UI can show "—" instead of "+Infinity%".
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Share of goals completed, 0–100. */
export function completionRate(completed: number, set: number): number {
  if (set === 0) return 0;
  return Math.round((completed / set) * 100);
}

export function formatChange(change: number | null): string {
  if (change === null) return "—";
  return `${change > 0 ? "+" : ""}${change}%`;
}
