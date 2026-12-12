# Milestone 10 — Hardening & deployment

## What was built

| Area | What | Where |
| --- | --- | --- |
| Security headers | Strict CSP, HSTS (production), `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, COOP/CORP. No `X-Powered-By`. `Cache-Control: private, no-store` on `/api/*`. | `lib/security/headers.ts`, `next.config.ts` |
| Shared rate limits | New `rate_limits` table. Better Auth stores its per-IP limits there (sign-in: 5/min, sign-up: 5/hour, everything else 100/min). DevOS's own per-user limits: mentor 6/min (chat and insights together), GitHub sync 10/hour, browser import 5/hour. One atomic upsert, safe across instances and under concurrency. | `lib/server/rate-limit.ts`, `lib/security/rate-limit-rules.ts`, `lib/server/auth.ts` |
| Error monitoring | `instrumentation.ts` `onRequestError` reports every server error as one redacted JSON log line, optionally to `DEVOS_ERROR_WEBHOOK_URL`. Server Action failures and Claude errors use the same reporter. New `app/global-error.tsx` shows only an error id. | `lib/server/monitoring.ts`, `lib/security/redact.ts` |
| Safe start-up | A production server checks its configuration and refuses to start if it's unsafe. `npm run check:env` runs the same check locally. | `lib/security/env-check.ts`, `scripts/check-env.ts` |
| Health check | `GET /api/health`: public, `{"ok":true}` or 503, no details. | `app/api/health/route.ts` |
| Deployment | Vercel and Neon guide, env table, migration and rollback steps. `engines.node >= 20.9`. | `docs/DEPLOYMENT.md` |

### CSP decision

DevOS uses Cache Components, so page shells are prerendered. Next's CSP guide says nonces don't work with prerendered shells. The policy is therefore static, and scripts allow `'unsafe-inline'` because Next's hydration scripts are inline. Everything else is locked: `default-src 'self'`, `connect-src 'self'` (an injected script couldn't send data anywhere else), no frames, objects or third-party scripts, `form-action 'self'`, `base-uri 'self'`. `'unsafe-eval'` is allowed in development only. The main XSS defence remains that React escapes everything and DevOS renders no user HTML.

## Security review (M10)

- **Authentication:** unchanged from M4. Database sessions, allowlist sign-up, encrypted OAuth tokens, explicit GitHub linking. Rate limits now hold across server instances.
- **Authorization:** a new test (`lib/security/server-actions.test.ts`) scans every `"use server"` file and fails if an exported action doesn't check the session. All 11 files pass. The route handlers (`/api/mentor`, `/reports/export`) check the session, and `/api/mentor` also checks the origin and content type.
- **API keys and env:** the Anthropic key, GitHub secret, auth secret and DB URLs are only read in `server-only` modules and never use a `NEXT_PUBLIC_` prefix. Logs pass through `redact()`. The env check never prints values.
- **Database access:** every query is scoped by the server-resolved `userId`. The test-database guards refuse the real database. GitHub tokens are only selected in the server-side sync.
- **Sensitive data:** client-facing queries select only safe columns (no tokens or passwords). CSV export holds numbers and dates only, so formula injection isn't possible. Production errors show only a digest.
- **Dependencies:** `npm audit` reports 0 vulnerabilities.

## Verification

- `npm run lint`, `tsc --noEmit`: clean.
- `npm test`: **443 tests in 40 files pass**, including the integration suites on `devos-test`:
  - shared limiter: exact limit, window reset, refused requests aren't counted, **parallel requests can't exceed the limit**;
  - Better Auth: the 6th sign-in from one IP gets **429**, with counts stored in Postgres;
  - mentor: the per-minute burst limit covers chat and insights together, and refused requests never reach Claude;
  - CSP and headers, redaction, error reports and the env check (unit tests).
- `npm run build`: passes.
- Browser check of the production build (`next start` on **devos-test**, throwaway allowlisted account, deleted afterwards): all 9 modules render, client navigation, a Server Action (create project) and the CSV export work, with **no CSP violations or console errors**. Live: protected route returns a 307 to sign-in; `/api/health` returns 200; sign-in attempts 6 and 7 return 429; the mentor API refuses unauthenticated requests.
- **Live GitHub smoke test** (devos-test's linked account, real GitHub API, read-only, nothing saved): 30 repositories, 371 contribution days, 12 months.
- **Live Claude smoke test:** not run, because `ANTHROPIC_API_KEY` isn't configured.

## Migrations

| Migration | devos-test | production |
| --- | --- | --- |
| `20261211120000_m6_m9` | ✅ applied | ⏳ pending |
| `20261212120000_m10_rate_limits` | ✅ applied, no drift | ⏳ pending |

Apply them to production with `npm run db:deploy` before deploying. See [DEPLOYMENT.md](../DEPLOYMENT.md).

## Limitations

- Browser-side errors are logged only in the browser console. There's no client error endpoint, which would be one more public write endpoint.
- Email verification and password reset still need an email provider. Sign-up is allowlist-only, which limits the impact.
- `'unsafe-inline'` for scripts (see the CSP decision above). Revisit if Next supports nonces with Cache Components.
- Per-IP auth limits depend on the host setting `x-forwarded-for` correctly (Vercel does).
