# Database setup (hosted PostgreSQL)

DevOS uses PostgreSQL through Prisma 7. These steps take about 5 minutes. **You** create the database and paste the connection strings into `.env.local`; that file is git-ignored, so credentials never enter the repo.

## 1. Create a database

### Option A: Neon (recommended)

1. Sign up at <https://neon.tech> and create a project (any region close to you; Postgres 17+).
2. In the project, create a database named **`devos`** (or use the default `neondb`; just keep the names consistent below).
3. Open **Connect** (the "Connection details" panel):
   - With **Connection pooling ON**, copy the URL. This is your **`DATABASE_URL`**; its host contains `-pooler`.
   - With **Connection pooling OFF**, copy the URL. This is your **`DIRECT_URL`**.

### Option B: Supabase

1. Create a project at <https://supabase.com> and note the database password you set.
2. **Project Settings → Database → Connection string**:
   - **Transaction pooler** (port 6543) → `DATABASE_URL`. Append `?pgbouncer=true` if it isn't there.
   - **Direct connection** (port 5432) → `DIRECT_URL`.

> **Why two URLs?** The app opens many short-lived connections, so it goes through a pooler. Migrations need a plain, direct connection, so the Prisma CLI uses `DIRECT_URL` (see `prisma.config.ts`).

## 2. Create `.env.local`

```powershell
Copy-Item .env.example .env.local
```

Open `.env.local` and replace the placeholders with the URLs from your provider. Keep the original credentials, hosts, ports, database names and channel binding. DevOS derives the driver settings in memory in [lib/postgres.ts](../lib/postgres.ts).

- Node and the maintenance scripts use `sslmode=verify-full` to verify the certificate chain and hostname.
- Prisma CLI 7.10 uses `sslmode=require&sslaccept=strict` for the direct, shadow and test connections. The native engine treats `verify-full` as an unsupported mode.
- For local QA only, set `TEST_DATABASE_URL` to a separate Neon branch. Run `npm run dev:test-db` to use it. Changing the database name, TLS settings or pooler suffix on the main host does not isolate a test database.

## 3. Create the tables and demo data

```powershell
npm run db:deploy
```

```powershell
npm run db:seed
```

- `db:deploy` applies the migrations in `prisma/migrations/` (creates all tables).
- `db:seed` creates the demo user (`demo@devos.local`) and demo data. It does nothing if the user already has data; `npm run db:seed -- --reset` wipes the demo user's data and reseeds it.

Then `npm run dev` and open <http://localhost:3000>.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | After editing `prisma/schema.prisma`: creates a new migration and applies it (development only). |
| `npm run db:deploy` | Applies existing migrations (fresh database, CI, production). |
| `npm run db:seed` | Demo user + data (safe: skips if data exists). |
| `npm run db:studio` | Opens Prisma Studio to browse tables in the browser. |
| `npm run db:generate` | Regenerates the Prisma client (also runs automatically on `npm install`). |

## Troubleshooting

- **"DATABASE_URL is not set"** → `.env.local` is missing or the variable is misspelled. Restart `npm run dev` after editing it.
- **`migrate dev` fails creating a shadow database** → create an empty second database (e.g. `devos_shadow`) and set `SHADOW_DATABASE_URL` in `.env.local`.
- **Neon cold start**: the first request after a few idle minutes can take a second or two while the database wakes up. That's normal on the free tier.

## Security notes

- Never commit `.env.local`, and never prefix these variables with `NEXT_PUBLIC_` (that would ship them to the browser).
- Authentication is configured separately: see [AUTH-SETUP.md](./AUTH-SETUP.md). The first account you create adopts the seeded demo data.
- If a connection string ever leaks, reset the database password in the Neon or Supabase dashboard; that invalidates the old URL.
