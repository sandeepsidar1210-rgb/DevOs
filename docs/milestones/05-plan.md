# Milestone 5 — Plan: Goals, DSA & Activity Tracking

> **Status:** ✅ **Approved 2026-11-28.** All four decisions in §3 were approved as recommended (per-user DSA details, per-user time zone, Neon-branch integration tests, Zod for new inputs). ✅ **Implemented**, see [05-goals-dsa-activity.md](05-goals-dsa-activity.md).
> Written 2026-11-28, after Milestone 4 (commit `c140efe`).
>
> **Progress:** migration `20261128120000_goals_dsa_activity` applied to the main database 2026-11-28 (row counts and DSA fingerprint identical before/after, drift empty). **Checkpoint 5a done** (goal planning, preferences, per-user time zone, integration tests on devos-test). **5b done** (DSA logging, see [05b-plan.md](05b-plan.md)). **5c done** (coding-time logging, no migration, see [05c-plan.md](05c-plan.md)). **5d done** (task unticking, cleanup, docs).
> Known 5a behaviour: carry-over skips goals whose *title* already exists on the target day, so renaming a carried-over goal lets it be offered again.

## 1. Context

The roadmap defines Milestone 5 as *"Goals, Projects, DSA — CRUD with Server Actions + Zod validation; dashboard reads live data."*

What already exists:

| Area | State before M5 |
| --- | --- |
| **Projects** | ✅ Full CRUD on PostgreSQL since M2b/M3 (create, edit with task sync, delete, tick task, search, filters). |
| **Skills** | ✅ Full CRUD (owned by M6 on the roadmap; not touched here). |
| **Goals** | ⚠️ Read + tick only. Seeded goals exist for **2026-11-21 only**; on any other day the dashboard says *"No goals for today. Planning daily goals arrives in Milestone 5."* |
| **DSA** | ⚠️ Read-only seeded demo data ("Demo data" badge: *"Logging your own problems arrives in Milestone 5."*). |
| **Coding activity** | ⚠️ Read-only seeded demo data (41 rows, last entry 2026-11-21). The chart, weekly hours and streak decay as days pass. |
| **Weekly targets** | ⚠️ Hard-coded in `features/dashboard/config.ts` (*"user-editable … comes with goal planning in Milestone 5"*). |
| **Dates** | ⚠️ "Today" is UTC (ARCHITECTURE §9). For a user in India (UTC+5:30), "today" flips at 05:30 local time. |

Current data (read-only check, 2026-11-28): 1 user, 6 projects (29 tasks), 20 skills, 24 DSA attempts linked to 24 catalog problems, 11 applications, 13 prep items, 5 goals (all on 2026-11-21), 41 activity rows (2026-11-08 → 2026-11-21). **All of it must remain intact.**

So the substance of M5 is **Goals, DSA logging and activity logging**, plus small Projects polish and removing the demo-data placeholders.

## 2. Checkpoints

Each checkpoint ends with lint, TypeScript, all tests, production build and a browser check before the next one starts.

### 5a. Goal planning + preferences

**Features**
- Create, edit, delete and **reorder** goals for a chosen day (ticking already works).
- A **day picker** on the dashboard's goals card: Today by default, previous and next day.
- **Carry over** yesterday's unfinished goals to today in one click. They're copied as new rows for today, and the originals stay as history.
- **Weekly targets per user** (coding hours, DSA problems, tasks shipped, learning sessions), editable in **Settings → Preferences**. Users without saved settings get today's defaults.
- **Time zone per user** (IANA name, e.g. `Asia/Kolkata`), editable in Settings and suggested from the browser. "Today", "this week" and streaks are computed in that zone (decision 2).

**Implementation**
- `features/goals/`: `actions.ts` (create, update, delete, reorder, carry-over), `data/queries.ts`, `lib/` (pure reorder, carry-over and validation), components (goal form dialog, goal list with drag/keyboard reorder).
- `features/settings/`: Preferences section (time zone select, weekly targets form) + `user_settings` queries and actions.
- `lib/dates.ts`: time-zone-aware `todayKey(timeZone)`, `weekRange(timeZone)`; existing DATE columns are unchanged (they already store calendar days).
- `features/dashboard/`: goals card gains add/edit/delete/reorder, day picker and carry-over; weekly targets read from settings; `config.ts` keeps only defaults.

### 5b. DSA logging

**Features**
- **Log a problem:** platform, title, URL or slug, difficulty, topics, date solved, time taken, status (Solved/Revisit).
- **Edit** and **delete** entries; toggle **Revisit** straight from the problem log.
- Stats, difficulty split, topic coverage and filters keep working, now on the user's own entries.
- The "Demo data" badge is removed: seeded entries become ordinary, editable entries.

**Implementation**
- `features/dsa/`: `actions.ts`, form dialog, row actions, validation (decision 4).
- Problem details live on the attempt (decision 1). Platform + slug still links to the shared `dsa_problems` catalog for future features ("other users also solved…"); the catalog row is found or created, and **never edited** by users.
- Slug derived from a pasted URL when possible (e.g. `leetcode.com/problems/two-sum/` → `two-sum`), otherwise from the title.

### 5c. Coding-activity logging

**Features**
- **Log time:** date, category (Projects/DSA/Learning), minutes, optional note, optional link to one of the user's projects.
- View, edit and delete a day's entries (from the dashboard's coding-activity card).
- Coding chart, weekly hours (+ change vs last week), streaks, "learning sessions" and the 2-hour daily strip all derive from these entries (logic already exists and is tested).

**Implementation**
- `features/activity/`: `actions.ts`, `data/queries.ts`, `lib/` (validation, daily cap), components (log-time dialog, day entries list).
- Project link: only the user's own projects are offered **and** checked server-side.

### 5d. Projects polish & cleanup

- **Untick tasks** directly from a project card (today only possible in the edit dialog).
- **Remove the "Demo data" badges** from the dashboard and DSA pages; no seeded rows are deleted.
- Update every "arrives in Milestone 5" message in code and docs (8 known places).
- Milestone 5 notes (`docs/milestones/05-goals-dsa-activity.md`), plus ROADMAP, ARCHITECTURE and README updates.

**Not touched:** Skills, Internships (M6), GitHub (M7), Reports (M8), AI Mentor (M9).

## 3. Decisions (recommended options)

### Decision 1 — Who owns DSA problem details

**Recommended:** each user owns their copy of the details. `title`, `difficulty` and `topics` move onto `dsa_attempts`; the migration **copies them from the catalog** so the 24 existing entries look identical; the shared `dsa_problems` catalog stays only for identity (platform + slug).

**Why:**
- With today's shared catalog, what one user types (a title, wrong difficulty or topics) would appear in **every other user's** log. That breaks the rule that one user's input never affects another user's view.
- Users disagree about topics, and some want to correct a difficulty. Per-user details make editing safe and simple.
- Keeping the catalog link preserves future features (e.g. "most-solved problems") at no cost.

**Alternative:** keep the shared catalog but make entries immutable after creation. *Downside:* the first user's typo or wrong difficulty is permanent for everyone, and nobody can fix their own log.

### Decision 2 — Time zone

**Recommended:** a per-user IANA time zone in this milestone, suggested from the browser (likely `Asia/Kolkata`), editable in Settings, defaulting to UTC when unset.

**Why:**
- Goals are planned per **day**. In UTC, an Indian user's "today" flips at 05:30. A goal planned at 01:00 local time would land on the previous day, and streaks would break or double-count around midnight.
- Doing it now, alongside the first features that write dates, avoids rewriting date logic later.
- Stored `DATE` columns don't change (they already hold calendar days), so the risk is low.

**Alternative:** stay on UTC until a later milestone. *Downside:* incorrect "today" for 5½ hours every day, which is visible immediately in goal planning.

### Decision 3 — Database integration tests

**Recommended:** run integration tests against a separate **Neon branch** (`devos-test`) via `TEST_DATABASE_URL` in `.env.local`. The owner creates the branch (about 1 minute) and adds the variable themselves.

**Why:**
- The riskiest code in M5 is the Server Actions (ownership checks, cross-references, caps). Unit tests can't prove they reject another user's IDs; tests against a real Postgres can.
- A Neon branch is an isolated copy: tests can create and delete users freely and **can never touch real data**.
- The test runner will **refuse to start** unless `TEST_DATABASE_URL` is set and differs from `DATABASE_URL`/`DIRECT_URL`.
- The same branch can be used to **rehearse the migration** first (§4).

**Alternative:** no DB tests; unit tests + the live `verify-isolation` script only. *Downside:* action-level isolation is checked only by hand and by that script, not by every `npm test`.

### Decision 4 — Validation library

**Recommended:** use **Zod** for the new M5 inputs (goals, DSA entries, activity entries, preferences), added as a direct dependency at **`zod@4.6.7`**, the exact version already installed through Better Auth (nothing new is downloaded). The existing, tested Projects and Skills validators stay as they are.

**Why:**
- The roadmap specifies Zod. One schema both checks the shape of untrusted action input and validates it, replacing the hand-written `parseXFormValues` + `validateX` pairs.
- It gives types inferred from the schema (no drift between type and validation) and field-level error messages for forms.
- Reusing the already-installed version adds no download and no new supply-chain exposure.
- Leaving working, tested validators alone avoids churn.

**Alternative:** keep hand-written validators everywhere. *Downside:* more boilerplate per form, and it diverges from the roadmap.

## 4. Database changes

**One migration, additive only plus one data-preserving copy.** No table or column is dropped, and no existing value is changed except filling the new columns.

| Change | Detail |
| --- | --- |
| **New table `user_settings`** | `userId` (PK, FK → users, cascade), `timeZone` (text, default `'UTC'`), `targetCodingMinutes` (default 1200), `targetDsaProblems` (15), `targetTasksShipped` (8), `targetLearningSessions` (3), timestamps. A missing row means defaults. |
| **`activity_logs` + columns** | `note` (text, nullable), `projectId` (nullable FK → projects, `ON DELETE SET NULL`). Index on `projectId`. |
| **`dsa_attempts` + columns** (decision 1) | `title`, `difficulty`, `topics`, then **`UPDATE … FROM dsa_problems`** to copy each attempt's catalog values, then `NOT NULL` on `title`/`difficulty`. `problemId` is kept. |
| **CHECK constraints** | Goal title 1–200 chars; activity minutes 1–1440 (the existing 0–1440 check is tightened only after verifying no zero-minute rows exist); DSA time 0–1440; weekly targets within sane ranges. |

**Safe application procedure**
1. Generate the SQL (`prisma migrate diff`), add the backfill and constraints, and **review it with the owner**.
2. Apply to the **Neon branch** first, then compare per-table row counts and spot-check the 24 DSA attempts before and after.
3. Apply to the main database with `npm run db:deploy`.
4. Drift check (`migrate diff` must be empty); row counts identical to before; DSA page renders identical titles, difficulties and topics.

No reset, reseed or data deletion is part of this milestone.

## 5. Data isolation

Same Data Access Layer as M4, extended to the new risks:

- **User from the session only.** Every query and Server Action uses `getCurrentUserId()`; no action accepts a user ID from the client.
- **Writes scoped by id + userId.** Update/delete use `where: { id, userId }` (or `updateMany`/`deleteMany` with `userId`); 0 rows affected → "not found".
- **Cross-references are ownership-checked.**
  - `activity.projectId` must be one of the caller's projects (else refused).
  - Goal reorder accepts only a set of IDs that **all** belong to the caller **and** to that day.
  - Carry-over reads only the caller's own goals.
- **No shared mutable data** (decision 1): users never edit catalog rows.
- **Per-user caps:** ≤ 50 goals per day, ≤ 50 activity entries per day, ≤ 1440 logged minutes per day, ≤ 100 DSA entries per day (configurable constants).
- **Verification:**
  - DB integration tests: a second user's IDs are refused for every new action.
  - The extended `scripts/verify-isolation.ts` (with permission) shows a second user sees none of the owner's goals, problems or activity.
  - The static scoping audit from M4 is re-run over the new code.

## 6. Testing & acceptance criteria

**Unit tests (Vitest)**
- Time-zone date math: `todayKey`/`weekRange` around local midnight, UTC+5:30 and UTC−x zones, month/year boundaries.
- Goals: reorder, carry-over (only unfinished, no duplicates on a second run), caps.
- DSA: slug extraction from URLs, validation (Zod schemas), filters on per-user details.
- Activity: validation, daily minute cap, project-link rules.
- Dashboard metrics with per-user targets and time zone.

**Integration tests** (decision 3, Neon branch, real Server Actions with a test session)
- Create/edit/delete for goals, DSA entries, activity, preferences.
- Another user's IDs refused for every update/delete/reorder/link.
- Caps enforced; invalid or tampered input rejected without partial writes.

**Acceptance criteria (Milestone 5 is done when):**
1. Goals can be planned, edited, reordered, ticked and carried over for any day; changes persist across reloads.
2. DSA problems and coding time can be logged, edited and deleted; the dashboard chart, weekly hours, streak and weekly targets update correctly.
3. "Today" and "this week" follow the user's time zone.
4. A second user sees none of the owner's new data (automated + live check).
5. The migration preserves every existing row (identical counts) and the 24 DSA entries display identically.
6. Lint, TypeScript, all tests, production build and `npm audit` pass; the secret scan of the commit is clean.
7. All changed pages work in the browser at desktop and 375 px widths.
8. Docs updated; no remaining "arrives in Milestone 5" placeholders.

## 7. Dependencies & risks

**Dependencies**
- `zod@4.6.7` as a direct dependency (decision 4; already installed transitively).
- A Neon branch + `TEST_DATABASE_URL` set by the owner (decision 3).
- No other new packages. Reordering uses accessible up/down controls rather than a drag-and-drop library.

**Risks**

| Risk | Mitigation |
| --- | --- |
| Changing the schema of the only copy of real data | Additive-only migration, rehearsal on a Neon branch, row counts before/after, drift check, no reset/reseed. |
| Backfill mistake in `dsa_attempts` | Copy runs in the migration's transaction; NOT NULL is applied only after the copy; spot-check all 24 rows on the branch first. |
| Time-zone bugs at day boundaries | Dedicated unit tests for midnight, +05:30 and negative offsets; stored DATE values unchanged. |
| Shared catalog leaking one user's input | Decision 1 (per-user details; catalog never user-edited). |
| Scope (largest milestone so far) | Four checkpoints, each fully verified before the next. |
| Dev-server caches after schema change (seen twice) | Already mitigated in `lib/server/db.ts` and `lib/server/auth.ts`; watched during 5a. |
| Tests touching real data | The test runner refuses unless `TEST_DATABASE_URL` is set and differs from the real URLs. |
| Abuse/runaway input | Per-user caps; Server Actions validate everything server-side. |

**Unchanged on purpose:** the test data from earlier verification (the imported "Weather CLI" project, the "Go" skill, the ticked goal) stays; the owner can edit or delete it in the app.
