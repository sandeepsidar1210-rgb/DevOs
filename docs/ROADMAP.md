# DevOS — Roadmap

Each milestone ends with: `npm run lint`, `npm run build`, a browser check, and a docs update.

| # | Milestone | Scope | Status |
| --- | --- | --- | --- |
| 1 | **Dashboard Foundation** | Dark design system, app shell (sidebar + top bar), dashboard widgets on labelled sample data. Frontend only. | ✅ Done |
| 2 | **Module shells & shared UI** | Real page layouts for all 8 modules with empty states; shared table, form and dialog primitives. | ⏳ Next |
| 3 | **Database** | PostgreSQL + Prisma schema (see ARCHITECTURE §5), migrations, seed script, data-access layer replacing sample data. | Planned |
| 4 | **Authentication** | Better Auth (email + GitHub OAuth), protected routes, per-user data scoping. | Planned |
| 5 | **Goals, Projects, DSA** | CRUD with Server Actions + Zod validation; dashboard reads live data. | Planned |
| 6 | **Skills & Internship Prep** | Skill levels/evidence, application pipeline board. | Planned |
| 7 | **GitHub Analytics** | OAuth token use, background sync, contribution heatmap, language stats. | Planned |
| 8 | **Productivity Reports** | Weekly/monthly aggregates, trends, export. | Planned |
| 9 | **AI Mentor** | Claude-powered chat and weekly insights from the user's own data. | Planned |
| 10 | **Hardening & deploy** | Security headers/CSP, rate limits, error monitoring, tests, deployment. | Planned |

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
