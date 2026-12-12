# DevOS — Roadmap

Each milestone ends with: `npm run lint`, `npm run build`, a browser check, and a docs update.

| # | Milestone | Scope | Status |
| --- | --- | --- | --- |
| 1 | **Dashboard Foundation** | Dark design system, app shell (sidebar + top bar), dashboard widgets on labelled sample data. Frontend only. | ✅ Done |
| 2 | **Module shells & shared UI** | Real page layouts for all 8 modules, command palette, shared table/filter/empty-state pieces, error & 404 pages, first unit tests. | ✅ Done |
| 2b | **Projects & Skills CRUD (localStorage)** | Create/edit/delete, search and persistence for Projects and Skills, as a bridge until the database exists. | ✅ Done |
| 3 | **Database** | PostgreSQL + Prisma schema (see ARCHITECTURE §5), migrations, seed script, data-access layer replacing sample data **and the localStorage stores** (with a one-time import of browser data). | ✅ Done |
| 4 | **Authentication** | Better Auth (email + GitHub OAuth), protected routes, per-user data scoping. Replaces the demo user in `lib/server/current-user.ts`. | ✅ Done |
| 5 | **Goals, DSA & Activity** | Goal planning, DSA logging, coding-time tracking and per-user preferences with Server Actions + Zod validation; dashboard reads live data. | ✅ Done |
| 6 | **Skills & Internship Prep** | Skill levels/evidence, learning goals, application pipeline board, interview rounds, prep checklist. | ✅ Done |
| 7 | **GitHub Analytics** | Read-only sync of public data, contribution heatmap, trends, languages, repositories linked to projects. | ✅ Done |
| 8 | **Productivity Reports** | Weekly/monthly aggregates, trends, export. | ✅ Done |
| 9 | **AI Mentor** | Claude-powered chat and weekly insights from the user's own data, with daily limits. | ✅ Done |
| 10 | **Hardening & deploy** | Security headers/CSP, rate limits, error monitoring, tests, deployment. | ✅ Done (deploy pending owner) |

---

## Milestone 1 — DevOS Dashboard Foundation

**Goal:** a polished, responsive dashboard UI that later milestones plug real data into.

**In scope**

- Design tokens for a dark theme (`app/globals.css`).
- shadcn/ui setup (`components.json`, `lib/utils.ts`) and only the primitives we use.
- App shell: collapsible-on-mobile sidebar with all 8 modules, top bar with page title, search trigger and profile.
- Dashboard widgets:
  - Overview stat cards (coding hours, DSA solved, active projects, current streak)
  - Coding activity chart (last 14 days, Recharts)
  - Today's goals (checkable, local state only)
  - Recent projects
  - Weekly progress (goal-by-goal progress bars)
- Placeholder routes for the other 7 modules so navigation works.
- Sample data in one typed file, with a visible "Sample data" label in the UI.

**Out of scope:** auth, database, GitHub/Claude APIs, persistence of any kind.

**Done when:** lint and production build pass with no errors, the dashboard renders correctly at mobile and desktop widths, and docs are updated.

### What was built (Milestone 1 notes)

See [`milestones/01-dashboard-foundation.md`](./milestones/01-dashboard-foundation.md).

---

## Milestone 2 — Module shells & shared UI

**Goal:** every module has its real page layout, so Milestones 3–9 only have to swap sample data for real data and add mutations.

**In scope**

- Command palette (`Ctrl K` / `⌘K`) that actually navigates between modules.
- Shared pieces: `EmptyState`, `SegmentedControl`, a styled table, search input.
- Module pages built on typed, labelled sample data with real client-side filtering:
  - **DSA Tracker** — stats, difficulty split, topic coverage, filterable problem log.
  - **Projects** — status filter, project cards with tasks progress.
  - **Skills** — skills grouped by category with current vs target level.
  - **Internship Prep** — application pipeline board by stage, prep checklist.
  - **Reports** — weekly/monthly summary with trend charts.
- **GitHub Analytics** and **AI Mentor** get designed "not connected yet" states instead of sample data — showing fake GitHub stats or fake AI answers would look like a real integration.
- `error.tsx` (in-shell) and a root `not-found.tsx`.
- Vitest with unit tests for pure helpers (formatters, filters, aggregations).

**Deliberately moved out:** dialogs and form primitives were planned for Milestone 5. *Update:* they arrived early in Milestone 2b, when Projects and Skills got real create/edit flows backed by localStorage.

**Done when:** lint, `tsc`, tests and build pass; every route checked in the browser at desktop and mobile widths; docs updated.

See [`milestones/02-module-shells.md`](./milestones/02-module-shells.md).

---

## Milestone 2b — Projects & Skills CRUD (localStorage)

Added after a verification pass showed Projects and Skills were read-only. Both modules now support create, edit and delete, search/filters (Projects), level updates and progress tracking (Skills), all persisted in localStorage. The persistence sits behind one store file per feature, so Milestone 3 replaces it without touching the UI.

See [`milestones/02b-local-persistence.md`](./milestones/02b-local-persistence.md) for the full test matrix and remaining limitations.

---

## Milestone 3 — Database (PostgreSQL + Prisma)

PostgreSQL on Neon through Prisma 7. Every module except Reports reads from the database; Projects, Skills and today's goals write through validated, user-scoped Server Actions. Dashboard numbers are computed from real rows. localStorage was removed, with a one-time import for Milestone 2b browser data. Until Milestone 4 all requests use one seeded demo user.

See [`milestones/03-database.md`](./milestones/03-database.md) for the verification log, file tour and remaining limitations, and [`DATABASE-SETUP.md`](./DATABASE-SETUP.md) for setup.

---

## Milestone 4 — Authentication (Better Auth)

Email/password and GitHub sign-in with Better Auth; allowlist-only sign-up; database-backed sessions; proxy plus a Data Access Layer for protection; explicit, verified-email-only GitHub linking from Settings; the first account adopted the demo data. Verified live: data isolation between users, logout invalidation, and protected routes.

See [`milestones/04-authentication.md`](./milestones/04-authentication.md) for the verification log and limitations, and [`AUTH-SETUP.md`](./AUTH-SETUP.md) for setup.

---

## Milestone 5 — Goals, DSA & Activity

Daily goal planning, DSA logging with multiple attempts, coding-time tracking, and per-user time zone and weekly targets. The dashboard now runs on the user's own entries; seeded rows became ordinary, editable ones. Daily caps hold under concurrency, and every Server Action is scoped to the signed-in user and tested against a separate database branch.

See [`milestones/05-goals-dsa-activity.md`](./milestones/05-goals-dsa-activity.md) for what was built and the remaining limitations.

---

## Milestones 6–9 — Skills & Internships, Reports, GitHub, AI Mentor

Built together on one additive migration (`20261211120000_m6_m9`). See [`milestones/06-09-completion.md`](./milestones/06-09-completion.md).

---

## Milestone 10 — Hardening & deployment

Strict security headers and CSP, shared Postgres-backed rate limits (Better Auth and DevOS's own), redacted error monitoring with an optional webhook, a configuration check that blocks unsafe production starts, `/api/health`, a test that every Server Action authenticates, and a deployment guide. The code is ready. Applying the `m6_m9` and `m10_rate_limits` migrations to production and deploying are left to the owner.

See [`milestones/10-hardening-deploy.md`](./milestones/10-hardening-deploy.md) and [`DEPLOYMENT.md`](./DEPLOYMENT.md).
