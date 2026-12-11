# Milestone 5 · Checkpoint 5c — Plan: Coding-time tracking

> **Status:** ✅ **Approved 2026-12-06**, all five decisions (§2) as recommended.
> Part of [Milestone 5](05-plan.md). Follows checkpoint 5b (commits `9d1c52d`, `c57d6cb`).
>
> **Progress (2026-12-06):** **C1–C4 done.** Final verification 2026-12-11: 367/367 tests, lint, TypeScript, build and `npm audit` (0 vulnerabilities) pass; every production table unchanged (read-only fingerprint).
> - **C1:** pure rules in `features/activity/lib/activity.ts`, 29 unit tests.
> - **C2:** `features/activity/actions.ts` (log / update / delete) and `data/queries.ts`; 23 integration tests on devos-test, including caps under concurrency.
> - **C3:** `features/activity/components/` (log-time dialog, day log, card wrapper); dashboard wired in, "Demo activity" badge removed, Y-axis ticks computed. Browser check on devos-test with a temporary user (deleted afterwards), desktop and 375 px.
> - **C4:** lint, TypeScript, build, secret scan clean; production's 41 activity rows unchanged (read-only check); no migration.
>
> **No migration.** Everything 5c needs was added by the 5a migration `20261128120000_goals_dsa_activity`.
>
> **Found during C4 (resolved 2026-12-11):**
> - *Network timeouts under full-suite load.* In 1 of 3 full `npm test` runs, the 10-way concurrency test got one `connect ETIMEDOUT` to Neon (IPv6 `ENETUNREACH`, then IPv4 timeout) while 29 files were connecting in parallel; in another run, two suites' first cleanup query failed the same way. The action returned the generic error and wrote nothing, and the cap invariant held. The test was **not** loosened. The isolated activity suite passed 5/5 runs, and the third full run passed 29/29. **Mitigated:** `vitest.config.mts` now caps `maxWorkers` at 3; one full run since, no timeouts.
> - *`npm audit`:* 2 new advisories in dev tooling (`cross-spawn` via ESLint/Prisma CLI, critical on Windows; `minimatch` via ESLint, low). Not caused by 5c (no dependency changed); **Fixed** in a separate commit: `cross-spawn` 7.1.2 and `minimatch` 11.0.12 (lockfile only).

## 1. Starting point (read-only check, 2026-12-06)

### Schema (`activity_logs`, identical on main and devos-test)

| Column / rule | State |
| --- | --- |
| `date` (DATE), `category` (`PROJECTS`/`DSA`/`LEARNING`), `minutes`, `source` (`MANUAL`/`GITHUB`, default `MANUAL`), `createdAt` | Since M3 |
| `note` (text, nullable), `projectId` (nullable) | Added in 5a |
| CHECK `minutes BETWEEN 1 AND 1440` (per entry) | 5a |
| CHECK `note IS NULL OR char_length(note) <= 280` | 5a |
| FK `projectId → projects(id) ON DELETE SET NULL` | 5a: deleting a project keeps the time and clears the link |
| FK `userId → users(id) ON DELETE CASCADE` | M3 |
| Indexes `(userId, date)`, `(projectId)` | M3 / 5a |

**Not enforced by the database, so enforced by the Server Actions:**
- the linked project belongs to the **same user** (the FK is not user-scoped, unlike DSA's composite FK);
- **≤ 50 entries** per user per day;
- **≤ 1,440 minutes in total** per user per day (a CHECK can't sum rows).

### Data (main)

41 rows, 2026-11-08 → 2026-11-21, one user, all `MANUAL`; busiest day 3 rows / 210 minutes; entries 15–150 minutes; no notes, no project links. **All existing data already satisfies the new caps.**

### Reused

- Dashboard math is already derived from activity rows (`features/dashboard/lib/metrics.ts`, tested): chart, weekly hours and change, streaks, learning sessions, the 2-hour daily strip. "Today"/"this week" follow the user's time zone (5a).
- `runSerializable` + `Refuse` (caps without races), `ActionResult` helpers, Zod schemas shared by form and action, `fieldErrors()`, `getUserToday()`, `activityCategoryMap`.
- UI: `Dialog`, `Select`, `Input`, `Textarea`, `DropdownMenu`, `FormField`, `InlineAlert`, `ConfirmDialog`, `EmptyState`, `SegmentedControl`.
- Integration harness: `resolveTestDatabaseUrl`, `useTestDatabase`, `createTestUser`/`deleteTestUsers`, the session mock.

## 2. Decisions (approved)

1. **Project ownership is checked in the action, no migration.** Inside the transaction, `project.findFirst({ id, userId })`; not found → field error. (A composite FK would need a migration and conflicts with `ON DELETE SET NULL`, which would also null `userId`; Postgres' column-list `SET NULL (col)` can't be expressed in Prisma and would cause drift. Projects never change owner.)
2. **Only `MANUAL` entries are editable/deletable.** Actions filter by `source: MANUAL` and never accept `source` from the client. `GITHUB` rows (M7) will be read-only. The 41 seeded rows are `MANUAL` and become ordinary entries.
3. **Loggable dates:** today and earlier in the user's time zone, back to 2000-01-01 (same rule as DSA).
4. **The "Demo activity" badge is removed in 5c**, as 5b did for DSA. 5d keeps the remaining cleanup and docs.
5. **The dashboard day list covers the last 14 days** (the chart window), loaded with the dashboard data, so switching days needs no request.

### Known limitation (decision 5)

> **Entries older than 14 days can be logged, but not viewed or edited on the dashboard.** The Log time form accepts any allowed past date (back to 2000-01-01), and those entries count in streaks and history. The dashboard's day list and chart show only the last 14 days, so older entries can't be opened there for editing or deletion until Reports (Milestone 8) provides a history view. The Server Actions themselves accept any date; the limit is only in the UI.

## 3. Checkpoints

### C1 — Pure rules and validation (no database, no UI)

`features/activity/lib/activity.ts`:
- `ACTIVITY_LIMITS = { entriesPerDay: 50, minutesPerDay: 1440, entryMinutesMax: 1440, noteMax: 280, earliestDate: "2000-01-01" }`, matching the CHECK constraints.
- `activityInputSchema` (Zod): `date` (real calendar day), `category` (`projects`/`dsa`/`learning`), `minutes` (whole, 1–1440), `note` (trimmed, ≤ 280, empty → `null`), `projectId` (string ≤ 64 or `null`/empty → `null`). Unknown keys (`userId`, `source`, …) are stripped.
- `toMinutes(h, m)` / `splitMinutes(total)` for the hours + minutes form fields.
- `isLoggableActivityDate(date, today)`.
- `checkDayRoom(date, usage, minutes)` → fits, or a refusal with a clear message (e.g. *"You've already logged 23h 30m on Nov 30; at most 30m more fits."*). `usage` is the day's entries and minutes; for an edit the action measures the day **without** the edited entry (query with `NOT id`, as DSA's `assertAttemptRoom` does), so it isn't counted twice and a move to another day is checked against that day alone. `remainingMinutes(usage)` gives the room left for the UI.
- `yAxisTicks(maxMinutes)` → hour ticks that cover the tallest bar.

Unit tests: schema edges, conversions, room-check boundaries (exactly at cap, one over, edit shrink/grow, move to a full day), date rule, ticks.

### C2 — Server Actions, queries, integration tests

`features/activity/actions.ts` (`"use server"`), same pattern as goals/DSA: Zod → session user id only → everything scoped by `userId` → `refresh()`.

- **`logActivityAction(raw)`**, in `runSerializable`: date rule (user's today) → project ownership via `tx.project.findFirst({ id, userId })` → count + sum minutes for that date → `checkDayRoom` → create with `source: MANUAL`.
- **`updateActivityAction(id, raw)`**, in `runSerializable`: find `{ id, userId, source: MANUAL }` or not found → date + project checks → room check on the *target* day excluding this entry → `updateMany({ id, userId, source: MANUAL })`.
- **`deleteActivityAction(id)`**: `deleteMany({ id, userId, source: MANUAL })`; 0 rows → not found.

Serializable transactions make the caps race-safe: of two parallel requests, Postgres aborts one, which retries against the other's result.

`features/activity/data/queries.ts`: `getActivityEntries(userId, start, end)` (with project name and an `editable` flag), `getProjectOptions(userId)`.

**Integration tests** (`features/activity/actions.integration.test.ts`, devos-test, scope `activity`; alice in `Asia/Kolkata`, bob):

| Group | Cases |
| --- | --- |
| Normal | Log with/without note and project (note trimmed, empty → null); several entries per day; edit minutes, category, note, project, date; delete; unlink; deleting a linked project keeps the entry with no link; `getDashboardData` reflects logged minutes (chart, weekly hours, streak, learning sessions). |
| Validation (nothing written) | minutes 0 / 1441 / 1.5 / `"60"`; unknown category; invalid date; tomorrow in alice's zone; 281-char note; `null`/garbage; smuggled `userId` or `source: "GITHUB"` ignored. |
| Authorization | Bob's project or a made-up project id refused on log and edit; bob's update/delete of alice's entry → not found, her row unchanged; a `GITHUB` row can't be edited or deleted. |
| Caps / multiple entries | 50 accepted, 51st refused; exactly 1,440 min accepted, +1 refused; edit that grows past the cap refused, shrinking accepted; move onto a full day refused; caps per user and per day. |
| Concurrency | 10 parallel 200-minute logs on one day → exactly 7 succeed, total ≤ 1,440; parallel logs near 50 entries never exceed 50. |

### C3 — UI and dashboard

`features/activity/components/`:
- **Log time dialog** (add/edit): date (default today in the user's zone), category, hours + minutes, optional project (own projects only), optional note with a counter; server field errors shown in place.
- **Day entries list**: previous/next day (keyboard-accessible) or click a chart bar; entries with category dot, duration, project, note and an Edit/Delete menu (delete confirms); day total and remaining room; empty-day state.

Dashboard: "Log time" button in the coding-activity card next to 7d/14d; the day list under the chart; the "Demo activity" badge removed; Y-axis ticks computed from the data; entries and project options loaded in the existing `Promise.all`.

Browser check with `npm run dev:test-db` at desktop and 375 px: log/edit/delete, both caps, link a project then delete it, chart/weekly hours/streak/daily strip update.

Not touched: Reports (sample data until M8), DSA, goals, the metrics formulas.

### C4 — Verification and notes

Lint, `tsc`, all tests, production build, `npm audit`, secret scan of the diff; a read-only recheck that main's 41 activity rows are unchanged; this file's progress note updated. The full docs pass (ROADMAP, README, ARCHITECTURE, Milestone 5 notes) stays in 5d.

## 4. Acceptance criteria

1. Coding time can be logged, edited and deleted; changes persist across reloads.
2. Chart, weekly hours and change, streak, learning sessions, daily strip and the coding target update from the user's own entries.
3. "Today" and dates follow the user's time zone; future dates are refused.
4. Another user's project can't be linked (log or edit); another user can't see, edit or delete entries (automated tests).
5. Both daily caps hold, including under concurrency.
6. No migration; main's existing 41 rows unchanged.
7. Lint, TypeScript, all tests, build and `npm audit` pass; secret scan clean.
8. UI works at desktop and 375 px.

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| Races exceed a cap | Serializable transaction + retry; concurrency tests. |
| Cross-user project link (no DB backstop) | Ownership check in the same transaction as the write; tested on log and edit. |
| Edit double-counts its own minutes | Room check excludes the edited entry; unit + integration tests. |
| Time-zone edge at midnight | Tested `todayKey`/`getUserToday`; integration tests in Asia/Kolkata. |
| Older entries not editable in the UI | Documented limitation (§2); actions accept any allowed date. |
