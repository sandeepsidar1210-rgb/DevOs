# Milestone 3 — Database (PostgreSQL + Prisma)

**Status:** ✅ Complete · lint ✓ · `tsc` ✓ · 85 unit tests ✓ · `next build` ✓ (works with **no** database credentials) · `npm audit` 0 vulnerabilities · migrated and seeded on Neon · every create/edit/delete/toggle tested in the browser **and checked directly in the database**.

## What changed

- **PostgreSQL on Neon** (hosted, PostgreSQL 18.7) via **Prisma 7.10.1** and the `@prisma/adapter-pg` driver adapter.
- **Schema + initial migration:** 10 tables, 10 enums, 9 foreign keys, 23 indexes, 5 hand-written CHECK constraints.
- **Seed script:** a demo user plus demo data, with dates shifted so the demo always looks current. Safe by default.
- **Every module except Reports reads from the database.** Projects, Skills and today's goals **write** through Server Actions.
- **Dashboard numbers are computed from real rows:** weekly coding time and its change, current and best streak, tasks shipped this week, learning sessions.
- **localStorage is gone,** replaced by a one-time **Import** banner for data saved during Milestone 2b.

## Verification log (21 Nov 2026)

| Step | Result |
| --- | --- |
| Env vars | `DATABASE_URL` = pooled (`-pooler` host), `DIRECT_URL` = direct, both `sslmode=require`, same host and database; `.env.local` is git-ignored. Values never printed. |
| Connection | Both URLs connected (PostgreSQL 18.7, database `neondb`, empty schema). |
| `npm run db:deploy` | Applied `20261121000000_init`. `prisma migrate status`: up to date. Drift check (`migrate diff`): empty, so the database matches `schema.prisma` exactly. |
| `npm run db:seed` | 1 user, 5 projects/27 tasks, 19 skills, 24 problems/attempts, 11 applications, 13 prep items, 5 goals, 41 activity rows over 14 days. A second run changed nothing (safety check). |
| Dashboard | Every stat matched a hand calculation (e.g. 1,200 min this week vs 1,020 → "20h, +18%"). |
| Projects | Create (with tasks), tick a task on a card (optimistic, `completedAt` set), edit with task sync (rename, status, untick, remove, add), search, status filter, delete (cancel, then confirm; tasks cascade-deleted). Each checked with SQL. |
| Skills | Add, level click (optimistic, confirmed), edit (rename + target), delete. Stats recomputed correctly each time. |
| Goals | Toggle persisted with `completedAt`. |
| Import | 2 new items imported, 2 duplicates skipped (not overwritten), localStorage cleared, banner gone. |

## Bugs found and fixed during verification

1. **Stale Prisma client after editing `.env.local`.** The dev server built the client while `.env.local` still held the placeholder URLs and kept reusing it (it's cached on `globalThis` to survive hot reloads). The cache now records the URL it was built with and rebuilds when `DATABASE_URL` changes. See `lib/server/db.ts`.
2. **Dialog content flickered while closing.** "Edit project" briefly became "New project", and delete confirmations went blank during the fade-out. New `hooks/use-dialog-state.ts` separates *open* from *what's shown* and keeps the last target until the dialog has closed.

## File tour

| File | What to learn from it |
| --- | --- |
| `prisma/schema.prisma` | The data model. Conventions are at the top: every user-owned table has `userId`, cascade deletes, enums in UPPER_SNAKE_CASE. |
| `prisma.config.ts` | Prisma 7 moved the connection URL **out of the schema** into this file. It loads `.env.local` with Node's built-in `process.loadEnvFile` and uses `DIRECT_URL` for migrations. |
| `prisma/migrations/20261121000000_init/migration.sql` | Generated offline with `prisma migrate diff --from-empty` (no database needed), plus hand-written CHECK constraints at the end. |
| `prisma/seed.ts`, `prisma/seed-data/*` | Idempotent seed. Builds its own Prisma client because `lib/server/db.ts` is `server-only`. |
| `lib/server/db.ts` | Lazy, server-only Prisma client with a driver adapter. Lazy so `next build` doesn't need the database. |
| `lib/server/current-user.ts` | **The single place that decides whose data a request sees.** Calls `connection()` (request-time only, never prerendered) and is wrapped in `cache()` (one lookup per request). Returns the demo user until Milestone 4. |
| `lib/server/action-result.ts`, `lib/action-result.ts` | The `ActionResult` shape every Server Action returns: field errors or a generic message, never raw database errors. |
| `lib/enum-map.ts` | Two-way mapping between DB enums (`IN_PROGRESS`) and UI labels ("In progress"). Typed so every enum value must have a label. |
| `lib/dates.ts` | `YYYY-MM-DD` keys ↔ Postgres `DATE` columns (UTC). |
| `features/*/data/queries.ts`, `get-*.ts` | Server-only reads, always filtered by `userId`, mapped to plain serialisable objects. |
| `features/*/data/mappers.ts` | Enum maps. Plain modules, so the seed can import them too. |
| `features/projects/actions.ts`, `features/skills/actions.ts`, `features/dashboard/actions.ts` | Server Actions: shape check → validation (same rules as the forms) → user-scoped write → `refresh()`. |
| `features/projects/lib/task-sync.ts` | Pure, tested plan for turning stored tasks into the edited list (update / create / delete, `completedAt` rules, no cross-project writes). |
| `features/dashboard/lib/metrics.ts` | Pure, tested streak, activity and hours calculations. |
| `features/browser-import/*` | One-time localStorage → database import, with all input treated as untrusted. |
| `app/(app)/*/page.tsx` | Pattern: static header + `<Suspense>` around an async section that calls `getCurrentUserId()` and the queries. |

## Key concepts

- **Partial Prerendering (◐ in the build output).** The header and layout are static HTML served instantly; the user's data streams in at request time inside `<Suspense>`. `connection()` in `getCurrentUserId` is what marks that boundary, and it's why the build never touches the database.
- **Server Actions are public endpoints.** Every action re-resolves the user on the server, checks the *shape* of its arguments (`parseProjectFormValues`), re-runs validation, and scopes writes with `where: { id, userId }`. Client-side validation is only for fast feedback.
- **`useOptimistic`** shows the expected result immediately (ticking a task, clicking a level). When the action's `refresh()` delivers new server data, React replaces the guess with the truth, or rolls it back if the action failed.
- **Pooled vs direct connections.** The app uses Neon's pooler (many short connections); migrations use a direct connection.
- **Defense in depth.** App validation, Postgres CHECK constraints, unique indexes (`userId, name`) and foreign keys each catch different mistakes.

## Decisions & trade-offs

- **Prisma 7.10.1 pinned.** npm's `latest` tag currently points at an 8.0 release candidate.
- **`effect` pinned to 3.22.5 via `overrides`.** It fixes a high-severity advisory in a dependency of Prisma's CLI, instead of downgrading Prisma.
- **Skills are per-user (no shared catalog).** This deviates from ARCHITECTURE §5's first sketch. A catalog only pays off with cross-user features and can be introduced by a migration. DSA problems *do* use a shared catalog (`dsa_problems` + `dsa_attempts`).
- **Single demo user until Milestone 4.** Production mode refuses to serve data unless `DEVOS_ALLOW_DEMO_USER=true`.
- **Reports stay on hard-coded sample data** until Milestone 8 (real aggregates).
- **Dates are UTC days.** Per-user time zones remain a known gap (ARCHITECTURE §9).

## Remaining limitations

- No authentication yet (Milestone 4). Do **not** deploy publicly.
- DSA, internships, activity and goals are seeded demo records you can't add to or edit yet (Milestones 5–6). The pages show a "Demo data" badge.
- Today's goals only exist for the seed day. On later days the card shows "No goals for today" until goal planning arrives (Milestone 5).
- No database-backed automated tests. The pure logic is unit-tested and the database paths were verified by hand; integration and E2E tests are planned with auth.
- **Action for you:** consider switching both URLs in `.env.local` from `sslmode=require` to `sslmode=verify-full`. It keeps today's certificate verification when the `pg` driver changes the meaning of `require` in its next major version.
- Test data left in your database from verification: an imported "Weather CLI" project, an imported "Go" skill, and the ticked "Read the Next.js caching guide" goal. `npm run db:seed -- --reset` restores the pristine demo data.
