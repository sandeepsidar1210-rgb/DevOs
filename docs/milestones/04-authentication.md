# Milestone 4 — Authentication (Better Auth)

**Status:** ✅ Complete, all 8 verification checks passed live · lint ✓ · `tsc` ✓ · 131 tests ✓ · `next build` ✓ · live isolation/logout script 18/18 ✓.

## Decisions (made with the project owner)

| Question | Decision |
| --- | --- |
| Sign-in methods | Email/password **and** GitHub |
| Who can sign up | **Allowlist** (`DEVOS_ALLOWED_EMAILS`); fails closed when empty |
| Demo data | The **first** real account adopts it; the demo user is removed |
| Email verification | **Deferred** until an email provider exists (before deployment) |
| Linking GitHub to an existing account | **Explicit only**, from Settings while signed in (no automatic linking by email) |

## What was built

- **Better Auth 1.7** with the Prisma adapter, database-backed sessions, and a migration adding `sessions`, `accounts` and `verifications` (`20261121120000_auth`, additive only).
- **Pages:** `/sign-in`, `/sign-up` (route group `(auth)`) and `/settings` (sign-in methods: Connect / Disconnect GitHub).
- **Protection in two layers:**
  - `proxy.ts` is an optimistic check: with no session cookie, you're redirected to `/sign-in?next=…`. It never touches the database.
  - `getCurrentUserId()` in `lib/server/current-user.ts` is the real check: it validates the session against the database on every page and Server Action.
- **Sign out** from the sidebar and the account menu; the current user is shown in the shell.
- **Allowlist** hook on user creation, covering both password sign-up and first-time GitHub sign-in.
- **Demo-data hand-over** (`lib/server/adopt-demo-data.ts`) in one transaction.
- **Explicit GitHub linking** with Better Auth's secure settings, made explicit and test-locked in `lib/auth/security-options.ts`.

## Security properties

- Passwords are stored as hashes only (Better Auth/scrypt), with a minimum length of 10.
- Session cookies are `httpOnly` and `SameSite=Lax` (`Secure` on https). Sessions are database rows, so sign-out deletes the row and a copied cookie stops working.
- GitHub OAuth tokens are **encrypted at rest**; scopes are `read:user,user:email` only (no repository access).
- **Linking rules**, enforced by Better Auth's link handler with our options:
  - GitHub's email must be **verified** (no trusted providers);
  - it must **equal** the account email;
  - the linking session must still be live;
  - one GitHub identity belongs to only one user.
- **No implicit linking:** "Continue with GitHub" never attaches to an existing account by email. Better Auth's `requireLocalEmailVerified` default is a second, independent guard.
- The last sign-in method can't be removed.
- Rate limiting is on (3 sign-in attempts per 10 s), and CSRF origin checks are on (cross-site requests get `403`).
- Redirect targets after sign-in are restricted to same-site paths (`safeNextPath`), so there are no open redirects.
- Every query and Server Action is scoped to the server-resolved `userId`, and no action accepts a user ID from the client.

## Verification log (28 Nov 2026)

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Email/password login | ✅ | Owner's live session (15:06:42) predates the GitHub link, so it came from password sign-in. The temporary test user also signed in over HTTP (200). |
| 2 | GitHub login for the linked account | ✅ | Integration test, then live: owner signed out and used "Continue with GitHub". The GitHub account row refreshed at 15:32:46.993 and a new session for the owner's ID was created 0.26 s later; still one user. |
| 3 | Both methods → same user ID | ✅ | `credential` and `github` rows both reference `QmmItS…`; only one user exists; the integration test asserts identical session user IDs. |
| 4 | Existing data intact | ✅ | 6 projects/29 tasks, 20 skills, 24 DSA, 11 applications, 13 prep, 5 goals, 41 activity; no orphans; owner snapshot identical before/after all tests. |
| 5 | Second user can't access data | ✅ | Live script: a temporary user saw 0 of 61 distinctive owner names on `/`, `/projects`, `/skills`, `/dsa`, `/internships`, `/settings`; `list-accounts` showed only its own method; it couldn't unlink the owner's GitHub by ID. Static audit: 32/32 DB calls scoped, 10/10 Server Actions resolve the user server-side. |
| 6 | Protected routes | ✅ | All 9 app routes → `307 /sign-in?next=…` when signed out; forged cookie → redirect with no data; link/unlink APIs → `401`. |
| 7 | Logout invalidates session | ✅ | Script: sign-out deleted the cookie's own session row (by token); replaying the old cookie → `get-session: null` and a redirect on `/projects`. Owner's account: the password session (15:06:42) was deleted on sign-out; only the new GitHub session remains. |
| 8 | No secrets in Git | ✅ | `.env.local` ignored and never tracked; 34 changed files scanned for the real secret values: 0 hits. |

### Issues found and fixed during M4

1. **Build tried to create auth at build time:** `getAuth()` was evaluated before `await headers()`. Reordered so prerendering stops first.
2. **Session endpoint returned 500 ("missing tables"):** the dev server reused a Prisma client generated before the auth models existed. The client cache now also keys on the generated class, and the auth cache keys on the client.
3. **"Account already exists" on GitHub sign-in:** expected, safe behaviour. Added explicit linking in Settings and clearer messages.
4. **Duplicate account** (`…@email.com` with all data plus an empty `…@gmail.com`): with the owner's explicit confirmation, the empty duplicate was deleted and the data-owning account's email corrected (`scripts/merge-duplicate-account.ts`, guarded, dry run first).
5. **Verification script assumption:** the first run counted an extra session created by the script itself. Fixed the script and re-ran: 18/18.

## Tests added

- `lib/auth/policy.test.ts`: allowlist parsing (fails closed), demo-email block, `safeNextPath` open-redirect cases.
- `lib/auth/security-options.test.ts`: locks every linking setting and `canUnlink`.
- `lib/auth/account-linking.integration.test.ts`: real Better Auth plus a fake GitHub. Verified link, encrypted token, both methods → same user, unverified/different email refused, no implicit linking, identity already linked elsewhere refused, last-method and signed-out protections. A mutation check (weakening the settings) made 5 tests fail, as intended.
- `features/auth/lib/errors.test.ts`: user-facing messages, including the link results.

Live, against the running app (needs permission, since it creates and deletes a temporary user): `npx tsx scripts/verify-isolation.ts --confirm-temporary-user`. Without the flag it refuses before touching anything.

`scripts/merge-duplicate-account.ts` is kept only as an **audit record** of the one-time account fix (item 4 above). It's locked: it exits before reading `.env.local` or connecting unless given `--unlock-completed-migration`, and even then its preconditions (exactly 2 users, empty duplicate, no GitHub link) no longer hold.

## Remaining limitations

- **No email verification or password reset yet.** Both need an email provider; planned before deployment.
- Settings is reachable from the account menu and `/settings` only (not the sidebar).
- `/github`, `/mentor` and `/reports` are static pages with no user data; the proxy still requires a session cookie.
- Rate limiting uses in-memory storage, so the limits reset on restart and aren't shared across instances. A shared store is needed for production.
- Times are still UTC-day based (ARCHITECTURE §9).
