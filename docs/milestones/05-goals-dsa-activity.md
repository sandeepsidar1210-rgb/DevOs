# Milestone 5 — Goals, DSA & Activity Tracking

**Status:** ✅ Complete, 2026-12-11. 5d verification: 367/367 tests in 29 files, lint, TypeScript and production build pass. Browser check on devos-test: unticking a completed task moved its project from 2/3 to 1/3 tasks (67% to 33%), and the change persisted after a refresh and in the database. 5d added no tests.

Plans and decisions: [05-plan.md](05-plan.md) · [05b-plan.md](05b-plan.md) · [05c-plan.md](05c-plan.md).

## What was built

| Checkpoint | Result |
| --- | --- |
| **5a: Goals & preferences** | Plan, edit, reorder, delete and carry over goals for any day. Per-user time zone and weekly targets in Settings → Preferences. |
| **5b: DSA logging** | Log problems and repeat attempts, edit or delete them, toggle Revisit. Each user owns their problem details; the shared catalog holds identity only. |
| **5c: Coding time** | Log, edit and delete time from the dashboard, with an optional project and note. Chart, weekly hours, streak and targets follow. |
| **5d: Cleanup** | Untick finished tasks from a project card ("N completed"). Outdated messages removed, docs updated. |

## Data and safety

- **Migrations:** `20261128120000_goals_dsa_activity` (5a) and `20261129120000_dsa_user_problems` (5b). 5c and 5d needed none.
- **Isolation:** the user id comes only from the session, and every read and write is scoped by it. Integration tests check that another user's ids are refused.
- **Caps per user and day:** 50 goals, 100 DSA entries, 50 time entries and 1,440 logged minutes.
- **Integration tests** run only on the Neon branch `devos-test` and refuse the real database. Vitest is capped at 3 workers, because one per CPU core caused Neon connection timeouts.

## Remaining limitations

- Time entries older than 14 days can be logged, but not viewed or edited until Reports (M8).
- Renaming a carried-over goal lets the original be offered again.
- A DSA attempt doesn't add coding time; log that separately.
- Internships still shows read-only demo data (M6), and Reports uses sample data (M8).
