# DevOS — Developer Operating System

A personal command center for software developers: coding activity, GitHub contributions, DSA progress, projects, skills, learning goals and internship prep — plus an optional AI mentor.

> **Status:** All 10 milestones complete; ready to deploy (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). **Sign in with email/password or GitHub** (Better Auth); sign-up is limited to an allowlist. Data lives in PostgreSQL (Neon) via Prisma 7 and is scoped per user. Every module runs on your own data. GitHub Analytics needs a connected GitHub account; the AI Mentor needs `ANTHROPIC_API_KEY` (see `.env.example`) and everything else works without it.

## Stack

Next.js 16 (App Router, Cache Components, Server Actions) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui · Recharts · PostgreSQL + Prisma 7.
Better Auth (email/password + GitHub).
GitHub GraphQL API (read-only) · Claude API (`@anthropic-ai/sdk`).

## Getting started

First set up the database (**[docs/DATABASE-SETUP.md](docs/DATABASE-SETUP.md)**) and authentication (**[docs/AUTH-SETUP.md](docs/AUTH-SETUP.md)**).

```bash
npm install
npm run db:deploy   # create tables
npm run db:seed     # demo user + data
npm run dev         # http://localhost:3000
npm run lint
npm test         # Vitest unit + integration tests (integration needs TEST_DATABASE_URL)
npm run build
npm run check:env   # production configuration check (no values printed)
```

## Project layout

```
app/                routes only — (app)/ is the route group with the sidebar shell
components/ui/      shadcn/ui primitives
components/layout/  sidebar, top bar, menus
components/shared/  DevOS building blocks (SectionCard, StatCard…)
features/<module>/  components, data access, pure logic (+ tests) and types per module
hooks/              reusable React hooks
config/             module/navigation config
lib/                helpers (cn, formatters)
prisma/             schema, migrations, seed
docs/               architecture, roadmap, setup, milestone notes
```

## Documentation

- [Architecture & planning](docs/ARCHITECTURE.md) — structure, system design, modules, DB design, security, challenges
- [Roadmap](docs/ROADMAP.md) — milestones and status
- [Milestone 1 notes](docs/milestones/01-dashboard-foundation.md) — dashboard foundation
- [Milestone 2 notes](docs/milestones/02-module-shells.md) — module pages, command palette, tests
- [Milestone 2b notes](docs/milestones/02b-local-persistence.md) — Projects & Skills CRUD, test matrix, limitations
- [Milestone 3 notes](docs/milestones/03-database.md) — PostgreSQL + Prisma, verification log
- [Milestone 4 notes](docs/milestones/04-authentication.md) — authentication, security properties, verification log
- [Milestone 5 notes](docs/milestones/05-goals-dsa-activity.md) — goals, DSA logging, coding time, limitations
- [Milestones 6–9 notes](docs/milestones/06-09-completion.md) — skills & internships, reports, GitHub, AI mentor
- [Milestone 10 notes](docs/milestones/10-hardening-deploy.md) — security headers, rate limits, monitoring, verification
- [Deployment](docs/DEPLOYMENT.md) — env vars, migrations, Vercel, monitoring, rollback
- [Database setup](docs/DATABASE-SETUP.md) — Neon/Supabase, env vars, commands
- [Auth setup](docs/AUTH-SETUP.md) — secret, allowlist, GitHub OAuth App
