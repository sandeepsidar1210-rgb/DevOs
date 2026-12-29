# Deploying DevOS

DevOS is a standard Next.js 16 app that needs **Node.js 20.9+** and **PostgreSQL** (Neon). The recommended host is **Vercel**, with the database staying on Neon. Any Node host that runs `npm run build` and `npm start` behind HTTPS also works.

> Nothing in this repo deploys automatically. Migrations are never run by the build. You run them yourself, once per release, before deploying the code that needs them.

## 1. Before the first deploy

1. **Database**: make sure the production branch has a backup (Neon: create a branch from production first, e.g. `pre-m10`).
2. **Check what's pending** (read-only):
   ```bash
   npx prisma migrate status          # uses DIRECT_URL from .env.local
   ```
   Production has all six migrations applied with no drift. The last two were:
   - `20261211120000_m6_m9`: M6–M9 tables (skills evidence, internships, GitHub, reports, mentor)
   - `20261212120000_m10_rate_limits`: the shared rate-limit table

   Both only **add** tables, nullable columns and indexes. Existing rows aren't changed.
3. **Only for a database with reviewed pending migrations**, apply them once:
   ```bash
   npm run db:deploy                  # prisma migrate deploy
   ```
   They were verified on `devos-test` first (all 6 applied, no schema drift).

## 2. Environment variables (Vercel → Project → Settings → Environment Variables)

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon **pooled** URL (`-pooler` host). Node enforces `sslmode=verify-full`. |
| `DIRECT_URL` | for migrations | Neon direct URL. Prisma CLI enforces `sslmode=require&sslaccept=strict`. Node maintenance scripts use `verify-full`. |
| `BETTER_AUTH_SECRET` | yes | 32+ random characters (`openssl rand -base64 32`). Use a **new** one for production, not your local one. |
| `BETTER_AUTH_URL` | yes | The public origin, e.g. `https://devos.example.com` (https, no trailing slash). |
| `DEVOS_ALLOWED_EMAILS` | yes | Comma-separated emails that may sign up. Empty means nobody can. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | optional | Both or neither. Create a **separate** GitHub OAuth App for production with callback `https://<your-domain>/api/auth/callback/github`. |
| `ANTHROPIC_API_KEY` | optional | Turns on the AI Mentor. Also set a monthly spending limit in the Claude Console. |
| `DEVOS_MENTOR_MODEL` | optional | Defaults to `claude-opus-5-5`. |
| `DEVOS_ERROR_WEBHOOK_URL` | recommended | https webhook (Slack/Discord incoming webhook, or any JSON endpoint) that receives error reports. |

Never set `TEST_DATABASE_URL` in production.

Check a configuration locally before deploying (prints problems, never values):

```bash
npm run check:env
```

A production server runs the same check when it starts and **refuses to start** on an error (e.g. a short secret, `http://` auth URL, database without TLS). Look for `"devos":"config"` lines in the logs.

## 3. Vercel settings

- Framework preset: **Next.js**. Build command: `npm run build` (the `postinstall` script runs `prisma generate`). Install command: `npm install`.
- Node.js version: 22.x or 24.x.
- Region: close to the Neon region (the Neon database is in `ap-southeast-1`, so pick Singapore, `sin1`).
- Vercel sets `x-forwarded-for` itself, which Better Auth's per-IP limits rely on. Behind any other proxy, make sure it **overwrites** that header rather than appending to what the client sent.

## 4. After deploying

1. `GET https://<domain>/api/health` should return `{"ok":true}`. Point an uptime monitor at it.
2. Sign in, open every module, and check that the browser console shows no CSP errors.
3. Settings → Connect GitHub → GitHub Analytics → **Sync now**.
4. If the mentor is configured: send one chat message.
5. Check the response headers once (`curl -I https://<domain>/sign-in`): `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`.

## 5. Monitoring

- Every unexpected server error (pages, Server Actions, route handlers) is logged as one JSON line: `{"devos":"error","source":…,"digest":…,"message":…}`. Prisma errors keep validated codes, model, client version and file locations in server logs. Raw database messages, SQL, credentials and request query strings are excluded. Webhook reports omit the file locations.
- Users see only an error id (the `digest`), which you can search for in the logs.
- With `DEVOS_ERROR_WEBHOOK_URL` set, the server sends the sanitized summary and codes to that endpoint.

## 6. Rolling back

- Code: redeploy the previous Vercel deployment (instant).
- Database: the M6–M10 migrations only add things, so older code keeps working against the newer schema. Restore from the Neon backup branch only if data itself went wrong.
