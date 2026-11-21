# Milestone 2 — Module Shells & Shared UI

**Status:** ✅ Complete · lint ✓ · `tsc` ✓ · 42 unit tests ✓ · `next build` ✓ (all routes static) · every route checked in the browser at desktop and 375px mobile width.

## What we built

| Route | What's there | Interactive |
| --- | --- | --- |
| `/` Dashboard | Now **aggregates** DSA and project data from those modules instead of keeping its own copies. | Range toggle, goal checkboxes |
| `/dsa` | Stats, difficulty split, topic coverage, problem log table | Search + difficulty + status filters, empty state |
| `/projects` | Project cards with task progress and "up next" tasks | Status filter with counts |
| `/skills` | Skills grouped by category with current vs target level; "Focus next" list | — |
| `/internships` | Stats, 5-column pipeline board, preparation checklist | Horizontal scroll on mobile |
| `/reports` | Period stats with % change, coding-hours and problems charts, history table | Weekly / monthly toggle |
| `/github` | "Connect GitHub" state, what will be read, what will never happen | — (connect is M7) |
| `/mentor` | Chat layout with example questions and a disabled input; how it will work | — (AI is M9) |
| any unknown URL | Root 404 page | Back to dashboard |

Plus: a working **command palette** (`Ctrl K` / `⌘K`, or the search button). It searches module names, descriptions and keywords ("leetcode" finds the DSA Tracker).

## File tour

| File | What to learn from it |
| --- | --- |
| `features/<module>/types.ts` | Domain types per module. `as const` arrays (`difficulties`, `projectStatuses`) give both a runtime list **and** a union type from one source. |
| `features/<module>/lib/*.ts` | **Pure functions** (filtering, grouping, stats). No React, no I/O — so they're trivially testable and reusable by the dashboard. |
| `features/<module>/data/get-*.ts` | Async data-access functions. Each returns sample data today and becomes a Prisma query in Milestone 3. |
| `features/dashboard/data/get-dashboard-data.ts` | The dashboard calls other modules' data functions in parallel with `Promise.all` and derives its stats, so every page shows the same numbers. |
| `components/layout/command-palette.tsx` | `cmdk` handles fuzzy search and keyboard navigation. A `useEffect` registers the global shortcut and cleans it up. |
| `hooks/use-is-mac.ts` | `useSyncExternalStore` with a server snapshot — the correct way to read a browser-only value (`navigator`) without a hydration mismatch. |
| `components/shared/segmented-control.tsx` | A **generic** component: `SegmentedControl<T>` types `onChange` to exactly the values you pass in. Now used by four features. |
| `components/shared/empty-state.tsx` | One empty-state look for "no results", "not connected" and errors. |
| `app/(app)/error.tsx` | Error boundary for every page inside the shell. Next 16 passes `error: unknown` and **`retry()`** (not `reset()` as in older versions). |
| `app/not-found.tsx` | Root 404 — handles unmatched URLs and returns HTTP 404. |
| `lib/sample-data.ts` | `SAMPLE_TODAY` and `IS_SAMPLE_DATA` — one switch for every "Sample data" badge and a fixed "today" for deterministic rendering. |
| `vitest.config.mts` + `*.test.ts` | Unit tests live next to the code they test. |

## Key concepts used

- **Derive, don't duplicate.** Counts like "24 solved" or "3 active projects" are computed from lists, never typed in twice. This is the same rule a database follows (normalisation).
- **Client-side filtering for small lists.** The problem log filters in the browser with `useMemo`. When lists grow, filters move into URL `searchParams` and the database does the work.
- **Honest integration states.** GitHub and the AI mentor show *what will happen* rather than fake numbers or fake answers. The GitHub heatmap is a decorative, uniformly empty grid.
- **Testing pure logic first.** Formatters and aggregations have the most edge cases (empty lists, zero baselines, month boundaries, time of day), and they're cheapest to test.

## Decisions & trade-offs

- **Dialogs and form primitives moved to Milestone 5.** Forms that can't save would be throwaway work.
- **`@types/node` bumped from `^20` to `^24`.** Vitest 5 needs ≥ 22, and this machine runs Node 24, so the types now match the runtime.
- **Vitest only, no Playwright yet.** Browser checks were done manually this milestone; end-to-end smoke tests come with auth (Milestone 4), when there are real flows worth protecting.
- **Vitest config is `.mts`** so Node loads it as ESM without a warning.
- **shadcn CLI alias bug happened again** (`cn` npm package installed, `from "cn"` imports). Fixed the same way. After any `shadcn add`, run:
  `grep -rn 'from "cn"' components/ui` — it should print nothing.

## Known limits

- Sample data for Reports isn't derived from the DSA log (the log only starts on Nov 1). Real aggregates in Milestone 8 fix this.
- Prep checklist and pipeline are read-only until Milestone 6.
- `error.tsx` was type-checked and built but not triggered in the browser; there's no page that throws yet.
