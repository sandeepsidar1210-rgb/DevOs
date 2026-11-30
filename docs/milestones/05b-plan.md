# Milestone 5 · Checkpoint 5b — Plan: DSA logging

> **Status:** ✅ **Approved 2026-11-29**, all four decisions (§7) as recommended.
> Part of [Milestone 5](05-plan.md). Follows checkpoint 5a (commit `cc82252`).
>
> **Progress:**
> - **Migration** `20261129120000_dsa_user_problems` applied to main on 2026-11-29, after a rehearsal on devos-test and a verified `pg_dump`.
> - **Data preserved:** counts identical, DSA display fingerprint unchanged (`5a0bc495b0927200`), drift empty.
> - **Checkpoint 5b done:** actions, UI, integration tests and a browser check on devos-test.
>
> **Found while building:** inside interactive transactions, Prisma 7's pg adapter reports serialization failures as `DriverAdapterError` (`TransactionWriteConflict`), not `P2034`. `lib/server/action-result.ts` now recognises both, so lost races are retried or reported properly. This also affects 5a's goal actions.

## 1. Starting point (read-only check of main, 2026-11-29)

| Fact | Value |
| --- | --- |
| Attempts / catalog problems | 24 / 24 (no unused catalog rows) |
| Users with DSA data | 1 |
| Problems logged more than once | **0** (every attempt is a different problem) |
| Attempt details differing from the catalog | 0 |
| Status | 18 Solved, 6 Revisit |
| Platforms | 23 LeetCode, 1 GeeksforGeeks |
| Topics | 1–2 per problem, 12 distinct, longest 14 chars |
| Time / dates | 6–50 min, 2026-11-01 → 2026-11-21 |

## 2. Scope

**In:**
- **Log a problem:** platform, optional URL (slug derived from it), title, difficulty, topics, date (default: today in the user's time zone), time taken, outcome.
- **Log another attempt** at an already-logged problem. It adds an attempt and never duplicates the problem.
- **Edit and delete:**
  - edit a problem's details (title, difficulty, topics, URL);
  - edit or delete one attempt;
  - delete a problem with all its attempts (confirmation required).
- **Toggle Revisit** from the problem log.
- **Problem log:** one row per problem (latest date, attempt count, best and last time, status), expandable to the attempt history.
- **Filters:** status (All / Solved / Revisit / Unsolved), search, difficulty, platform.
- **Stats, charts and dashboard** work on the new model (definitions in §4).
- **Badge:** the "Demo data" badge on the DSA page is removed; seeded entries become ordinary, editable entries.

**Out:**
- Coding-time logging (5c). An attempt does **not** add coding minutes.
- Notes per attempt.
- Platform imports.
- "Others also solved…" features.

## 3. Storage

```
dsa_problems       shared catalog: identity only (platform + slug, unique); never user-edited
      ▲ problemId
dsa_user_problems  NEW: the user's copy (title, difficulty, topics, url, revisit); unique (userId, problemId)
      ▲ (userProblemId, userId)  composite FK
dsa_attempts       history: solvedAt, timeMinutes, outcome (+ userId, problemId)
```

- **The attempt's old detail columns** (`title`, `difficulty`, `topics`, `status`) are kept with their data. They are no longer read or written, and are marked deprecated in the schema (decision B).
- **`problemId` on attempts** stays and is written as the problem's catalog id, so catalog-level analytics remain possible.

## 4. Difficulty, topics, status, attempts

- **Difficulty and topics:** on the user's problem; up to 10 topics, each 1–40 chars. The form suggests the user's existing topics.
- **Outcome per attempt:** `SOLVED`, `SOLVED_WITH_HELP` or `NOT_SOLVED` (decision C).
- **Revisit per problem:** a flag the user toggles.
- **Displayed status** (computed): Revisit if flagged; else Solved if any attempt is solved (with or without help); else Unsolved.
- **Stats:**
  - *Problems solved:* distinct problems with at least one solved attempt.
  - *This week / weekly target:* distinct problems with a solved attempt in the last 7 days (re-solves count as practice).
  - *Average time:* over solved attempts.
  - *Difficulty split, topic coverage:* per distinct solved problem.
- **Numbers for today's data:** each problem has one attempt, so these give exactly the current numbers (tested).

## 5. Catalog and user records

- **Logging a problem**, in one transaction:
  1. find or insert the catalog row by `(platform, slug)`;
  2. find or create the user's problem;
  3. add the attempt.
- **Slug from the URL:**
  - LeetCode `/problems/<slug>/`;
  - Codeforces `/problemset/problem/<n>/<X>` or `/contest/<n>/problem/<X>` → `<n><X>`;
  - GeeksforGeeks `/problems/<slug>/`;
  - HackerRank `/challenges/<slug>/`.
  Without a URL, the slug comes from the title.
- **The catalog is never updated or deleted by users.** A new row takes the first logger's title, but nobody sees catalog titles. Deleting a user problem keeps the catalog row (`Restrict`).
- **URLs** (decision D): optional, http(s) only, on the chosen platform's domains, at most 500 chars. Rendered with `rel="noopener noreferrer"`.

## 6. Data isolation

- **User from the session only** (`getCurrentUserId()`); any client-sent `userId` is ignored.
- **Every query and write** is filtered by `userId`; updates and deletes use `where: { id, userId }`.
- **Composite FK:** `dsa_attempts (userProblemId, userId)` → `dsa_user_problems (id, userId)`. The database itself refuses an attempt on another user's problem.
- **The catalog is insert-only** for users.
- **Caps:** at most 100 attempts per user per day, at most 5,000 problems per user, plus title, topic and URL limits (Zod and CHECK constraints).
- **Concurrency:** unique constraints decide simultaneous logging of the same problem; the losing request re-reads and adds its attempt to the existing problem.

## 7. Decisions (approved)

- **A. Data model:** a per-user problem table plus attempts.
- **B. Old attempt columns:** kept and unused. Dropping them is a later step that needs approval.
- **C. Outcomes:** Solved / Solved with help / Not solved; Revisit is a separate per-problem flag.
- **D. URLs:** optional, http(s), restricted to the platform's domains.

## 8. Migration (one transaction)

1. `CREATE TYPE "AttemptOutcome"`, then `CREATE TABLE dsa_user_problems` with its unique keys, foreign keys and CHECKs.
2. **Copy:** one row per existing `(userId, problemId)`, with details from the latest attempt and `revisit = any attempt was REVISIT`. That's 24 rows.
3. **Attempts:**
   - add `outcome` (default `SOLVED`, correct for all existing rows, since "Revisit" meant solved but practise again) and `userProblemId`;
   - backfill `userProblemId`, then set it `NOT NULL` and add the composite FK.
4. **Old columns:** the attempt's `title` and `difficulty` lose `NOT NULL`. No data changes.

**Procedure:**
1. SQL review with the owner.
2. Rehearsal on devos-test. Snapshots before and after; the display fingerprint is extended to the new model and must stay `5a0bc495b0927200`.
3. Drift check, a fresh `pg_dump` of main, and the owner's approval.
4. `npm run db:deploy`.
5. Snapshot, drift check, `prisma generate`.

## 9. Tests and acceptance

- **Unit:**
  - slug and URL rules for each platform;
  - Zod schemas;
  - status calculation;
  - stats with repeats, re-solves and unsolved attempts;
  - today's 24 entries producing today's numbers.
- **Integration (devos-test, the real actions):**
  - log new, log again, edit details, toggle revisit, edit and delete an attempt, delete a problem;
  - two users on the same problem (one catalog row, separate details);
  - the catalog never modified;
  - cross-user IDs refused;
  - the composite FK enforced;
  - caps; tampered input; concurrent duplicate logging.
- **Browser** (`npm run dev:test-db`): the full flow at desktop and 375 px.

**Acceptance criteria:**
1. Problems and attempts can be logged, edited and deleted; Revisit toggles; changes persist.
2. Logging an already-logged problem adds an attempt and never creates a duplicate.
3. The 24 existing entries display identically, with identical stats and dashboard numbers.
4. A second user never sees or changes the owner's problems, attempts or details; the catalog is never user-edited.
5. Lint, TypeScript, all tests, build and `npm audit` pass; the secret scan is clean.
6. Migration: identical counts, empty drift, a backup taken, and approval before main.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| The copy groups attempts wrongly | It's 1:1 today (0 repeats). Grouping is defined anyway, and the original columns are untouched. |
| "Revisit" lost | REVISIT → `revisit = true`, outcome SOLVED; displayed status is fingerprinted for all 24. |
| Stats change meaning | Identical for today's data, proven by a test and before/after numbers. |
| `NOT NULL` fails mid-way | It runs after the backfill; one transaction; rehearsal first. |
| Deprecated columns cause drift or confusion | They stay in `schema.prisma`, marked deprecated, so drift stays empty. |
| New client against an unmigrated database | Deploy first, then `prisma generate`. |
| A wrong URL links to the wrong catalog problem | Harmless: details are per user and the catalog is identity only. |
