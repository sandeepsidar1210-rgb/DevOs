# DevOS — Developer Operating System

A personal command center for software developers: coding activity, GitHub contributions, DSA progress, projects, skills, learning goals and internship prep — with AI-powered insights later on.

> **Status:** Milestone 2b complete. **Projects and Skills are fully functional** (create, edit, delete, search, progress) with data **saved in your browser (localStorage)** until the database arrives in Milestone 3. Other modules run on clearly labelled sample data; GitHub and the AI mentor show "not connected yet" states. No auth, database or external API yet.

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui · Recharts.
Coming later: PostgreSQL + Prisma, Better Auth, GitHub REST API, Claude API.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm test         # Vitest unit tests
npm run build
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
docs/               architecture, roadmap, milestone notes
```

## Documentation

- [Architecture & planning](docs/ARCHITECTURE.md) — structure, system design, modules, DB design, security, challenges
- [Roadmap](docs/ROADMAP.md) — milestones and status
- [Milestone 1 notes](docs/milestones/01-dashboard-foundation.md) — dashboard foundation
- [Milestone 2 notes](docs/milestones/02-module-shells.md) — module pages, command palette, tests
- [Milestone 2b notes](docs/milestones/02b-local-persistence.md) — Projects & Skills CRUD, test matrix, limitations
