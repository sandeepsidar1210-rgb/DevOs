# M13 · GitHub in the daily workspace

Both applications use the existing Better Auth GitHub OAuth app. Configure the server callback at /api/auth/callback/github on the same origin as BETTER_AUTH_URL. Keep the OAuth client ID and secret on the server. The native client starts an explicit link from Account or Today using the installed Better Auth Expo client and the registered com.devos.mobile scheme. The browser handles GitHub consent. The app checks link status with the server on return. It never treats callback parameters as proof of connection.

The existing account policy requires a matching verified GitHub email. Users must keep at least one sign-in method. A disconnect removes the provider link and requests cleanup of that user's snapshot. Projects survive with their repository reference cleared. Revoke GitHub's grant separately in GitHub settings if desired.

## Data and permissions

The provider uses read:user and user:email. DevOS requests no repository write or private repository scope. The server keeps encrypted provider tokens and disables Better Auth's public get-access-token and refresh-token routes. The server SDK reads the linked account's credential when making a GitHub GraphQL request.

| API | Behavior |
| --- | --- |
| GET /api/v1/github | Current account's link status, sync timestamp, owned public repositories, language shares, contribution counts and monthly totals |
| POST /api/v1/github | Validated sync or forget operation. Forget refuses while the account is connected |
| GET /api/v1/github/recent | Recent public pull requests and issues by the linked user and default-branch commits from up to six recently pushed public repositories |
| GET /api/v1/github/recent?repositoryId=… | Public pull requests, issues and default-branch commits for a repository from this user's current snapshot |

GitHub supplies contribution days. Contributions never become coding minutes. The language mix excludes forks. Repository views include that repository's own languages. Recent work is fetched on demand. A commit on a repository can be authored by another contributor. The feed contains up to twelve issues and twelve pull requests, plus three commits per repository on the overview or twelve on a repository. Sync refuses incomplete results above 500 repositories to preserve the last snapshot.

## Local verification

From the repository root, use the isolated dev:test-db script. After a successful production build, run `node scripts/dev-test-db.mjs --built -H 127.0.0.1 -p 3000` with the local Better Auth origin. Connect an authorized phone, run `adb reverse tcp:3000 tcp:3000`, and install `adb install -r mobile/dist/DevOS-M13-QA-arm64-v8a.apk`. The QA build is for isolated testing only.

1. Sign in, verify the four daily modules, then open GitHub from Today and Account.
2. With a test GitHub identity, confirm the OAuth callback matches the isolated server. Authorize on the phone and verify that web and native show the same login and repositories.
3. Search and filter, open a repository, examine history, and check refresh and cooldown feedback.
4. Compare Today after sync. Sign out and switch users to verify isolation.
5. Use disposable accounts for disconnect and revoked-authorization tests. Never revoke a real user's grant during automated testing.

## M14 design only · coding platforms

No importer, platform credentials, new tables, backfill or schema migration ship in M13. The following is a proposed design for a later review.

### Preserve the current model

- DsaProblem is a shared identity keyed by platform and slug. Keep its existing keys and catalog rows stable.
- DsaUserProblem owns the user's title, difficulty, topics, platform URL and revisit choice. Preserve the unique user and catalog pair and the composite ownership reference from DsaAttempt.
- DsaAttempt is the user's attempt history. Completion stays derived from successful outcomes, including solved with help. Existing rows continue to be manual history. Leave deprecated fields untouched.
- Reuse platform URL validation, problemSlug, findTrackedProblem, account timezone conversion, daily limits, serializable writes and the last-attempt rule. Keep manual entry available with no connection.

### Proposed boundaries

| Record | Proposed identity | Responsibility |
| --- | --- | --- |
| Platform connection | User, platform and external account | Provider-supported consent or an explicitly supplied export, status, cursor, last success, retry time |
| Problem reference | Platform and stable external problem ID | Map a canonical validated URL and aliases to a catalog problem without rewriting its slug |
| Submission reference | Connection and stable external submission ID | Preserve remote instant, result and language, reference an owned attempt, record source and correction state |
| Import conflict | User, connection and submission | Hold an ambiguous candidate, changed identity or competing correction for user review |

A server-only adapter should emit validated pages containing external account, problem and submission IDs, canonical problem URL, submission timestamp with zone, verdict, and optional duration. Store no source code. Only use a supported source with permission. If stable identifiers or a supported source are absent, leave automated synchronization disabled. Do not collect passwords, browser cookies or scraped sessions.

### Reconciliation

1. Resolve the signed-in owner and active connection, verify the provider identity and reject cross-account responses. Treat all remote fields as untrusted.
2. Resolve by platform and external ID first, then exact platform and validated URL slug. Treat loose title matches or distinct URLs as review candidates. Never merge across platforms or users.
3. Deduplicate submissions by connection and external submission ID. Replaying a page must produce no additional attempts. Identical dates, titles or durations alone never prove identity. Ask before reconciling an existing manual attempt.
4. Preserve the original instant and derive the calendar key in the user's timezone at import. Unknown time spent must stay unknown in provenance. A runtime measurement is not effort. Retain manual edits as overrides. Keep a suppression marker for user-removed imports.
5. Commit each validated page, its ownership references and cursor together. Reject stale connection versions and recheck daily caps. Partial or rate-limited responses leave prior history intact. Surface pending review, syncing, success, retry and reauthorization states separately.
6. Disconnect stops new imports. Keep accepted personal records unless the user explicitly requests removal. Require a separate additive migration review and isolated tests before implementation.

Acceptance cases should include replay, provider rename, two platforms with the same title, conflicting URLs, identical submissions from different accounts, local midnight, missing duration, partial pages, concurrent manual edits, revoked access, and correction persistence.
