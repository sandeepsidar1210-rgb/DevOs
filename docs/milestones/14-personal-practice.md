# M14 · Personal LeetCode records

DevOS works with your own submission records. A saved username links to a public profile. It does not prove ownership, log into LeetCode or fetch that page. The [LeetCode terms](https://leetcode.com/terms/) prohibit scraping. No documented, permitted public submission feed suitable for this integration was identified. There is no background request to LeetCode, browser automation, third-party stats proxy or password/cookie field.

## Import on web and Android

1. Open DSA, then LeetCode. Save your username. Leave the repository blank for local paste. Existing manual practice works without a profile.
2. Prepare personal records you have permission to use. This is a DevOS interchange format. Replace the illustrative values below with your own submission ID, problem number, URL slug, time and result. Do not include credentials, solution code or problem statements.
3. Paste the JSON and choose **Sync pasted records**. Each batch holds 1–50 submissions. Keep the document within 24 KB and requests within 32 KiB. Start with **Review**. Read the latest result in Sync history.
4. For repeatable remote reads, optionally choose one of your public repositories at connection time. First sync GitHub in DevOS. Put the same document at `devos/leetcode.json` on the default branch. Only do this if you intend to make those records public. DevOS never writes to GitHub. Choose **Sync from GitHub** after updating that file. To change sources, disconnect and reconnect. The paste option remains available.
5. Expand a problem on web or open its mobile details to write private notes, set its learning status and mark it for another visit. Disconnecting keeps the log, notes and history. Removing a linked attempt suppresses its submission ID on future imports.

```json
{
  "version": 1,
  "username": "example",
  "submissions": [
    {
      "id": "123456789",
      "problemId": "1",
      "slug": "two-sum",
      "title": "Two Sum",
      "difficulty": "Easy",
      "topics": ["Array", "Hash Table"],
      "submittedAt": "2025-12-01T22:45:00+05:30",
      "verdict": "Accepted",
      "language": "TypeScript",
      "minutes": 18
    }
  ]
}
```

Both IDs are positive decimal strings. The slug is the segment following `/problems/`. Difficulty must be Easy, Medium or Hard. Verdict must be Accepted or Rejected. Timestamps need UTC or an explicit offset. Topics, language and actual minutes spent are optional. Omit unknown duration. Never substitute judge execution time. Split larger histories into batches. A file refresh adds unseen IDs and leaves previous history intact.

## Reading the numbers

| Surface | Source and meaning |
| --- | --- |
| Solved, difficulty and topic counts | Your own distinct tracked problems with at least one solved or assisted solve. An accepted submission is a solve. A revisit flag leaves the solve intact. |
| Daily and seven-day activity | Distinct problems solved in that local day or rolling window. A re-solve can contribute on another day. The cumulative line counts each first solve once. |
| Streaks | Consecutive account-calendar days with a solve. The current streak can end yesterday until today is over. |
| Recent submissions | The 12 most recent imported verdicts and times, with local corrections kept separately. Full attempt history is under each problem. |
| Source verification | GitHub access, repository identity, public visibility, user ownership and schema are checked. The contents are self-reported. No LeetCode-wide totals, hidden submissions, official streaks, contest participation or ratings are inferred. |

## Conflicts and safety

The user, platform and submission ID are unique together. Within one user, an external problem ID can identify only one catalog problem on that platform. A conflicting URL or a changed submission identity, instant or verdict aborts the batch. Fix the source and retry. Personal notes, difficulty, topics, revisit flags and adjusted attempts survive replays.

When a tracked problem has a same-day manual attempt, Review stops the batch. Match links one unambiguous manual attempt of the same outcome class. Separate records an additional attempt. These choices apply to the entire batch, so split it if different submissions need different decisions. For a title-only ambiguity, set the correct problem URL on the web before retrying. A different platform is always a separate identity.

The authenticated web action and `/api/v1/practice` share one service. The strict M13 `/api/v1/dsa` contract stays compatible. Each remote read uses the existing GitHub service and a [GraphQL blob](https://docs.github.com/en/graphql/reference/git#blob) at a fixed path. Owners and permissions are rechecked before committing. The normalized results are cached in the shared database. Successful remote reads have a 60-second cooldown. Rate limits are 20 sync requests and 12 connection changes per user per hour. Entries are applied atomically. Rejected batches do not advance last success. Recent attempts to sync are visible in history. Invalid request bodies and rate-limit refusals are returned directly.

## Rollout

The additive Prisma migration `20261227000000_dsa_intelligence` must precede use of the M14 backend. It adds owner-scoped profiles, sync history, submission references and problem metadata. Existing attempts have no reference and remain manual. Only the isolated branch was migrated during implementation. Use the QA build and isolated backend as described in [Android builds](../../mobile/ANDROID.md). Do not point a QA build at a production backend.
