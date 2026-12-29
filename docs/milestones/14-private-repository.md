# M14 extension — private DSA repository review

DevOS reads the private main branch of `sandeepsidar1210-rgb/DSA_practice`. This opt-in source is independent of the public `devos/leetcode.json` importer. Existing GitHub login permissions stay unchanged. The server looks up the installation directly. No GitHub App OAuth callback, webhook or background job is required.

## One-time setup

1. In GitHub Settings → Developer settings → GitHub Apps, register a dedicated private app owned by the repository owner. Set a homepage, disable webhooks and leave user authorization during installation off. Only allow installation on your own account.
2. Enable only **Contents → Read-only** and the mandatory **Metadata → Read-only**. Leave all other permissions off. Install on **Only select repositories** and select **DSA_practice** alone. Do not select all repositories. The server rejects all-repository installations and extra permissions. Each access token is explicitly scoped to one numeric repository ID.
3. Note the numeric **App ID**. Generate a private key and store it outside the repository. Use the server's secret manager or ignored root `.env.local`. Never put these settings in Expo, an EXPO_PUBLIC variable, a browser form, the GitHub repository, a log or a chat.
4. Obtain the two numeric pins with an authenticated GitHub CLI on the owner's machine. This command prints only IDs and visibility.

   ```powershell
   gh api repos/sandeepsidar1210-rgb/DSA_practice --jq '{owner_id: .owner.id, repository_id: .id, private: .private}'
   ```

5. Configure the four server settings below. Use the private key's PEM text, with real newlines or literal `\n` between lines. Restart the Next.js backend after setting them.

   | Server setting | Value |
   | --- | --- |
   | DSA_GITHUB_OWNER_ID | Numeric owner ID from the command |
   | DSA_GITHUB_REPOSITORY_ID | Numeric repository ID from the command |
   | DSA_GITHUB_APP_ID | Numeric App ID from GitHub |
   | DSA_GITHUB_PRIVATE_KEY | Private PEM held by the server |

6. Use the existing isolated database guard before testing. With `TEST_DATABASE_URL` configured and verified separate from both real endpoints, check `npx prisma migrate status --config prisma.test.config.ts`. The new migration is `20261228160000_private_dsa_repository`. Apply only reviewed pending migrations on the isolated branch via `npx prisma migrate deploy --config prisma.test.config.ts`. Run `npx prisma generate --config prisma.test.config.ts` and `npm run dev:test-db`.
7. Sign in and link the repository owner's GitHub identity through the existing DevOS account settings. The private panel is visible only to that linked account with complete server settings. Open DSA → Private repository on web, or DSA → Private GitHub on Android. For the USB QA build use `adb reverse tcp:3000 tcp:3000` with the isolated backend.
8. Scan once and check the suggestions. No solve is written until confirmation. Confirm a known problem with the correct title, difficulty, local date and tracked minutes. Verify it on the other client after refresh. Try a language duplicate, skip a suggestion, and sync after a minute. An unchanged HEAD needs no new tree. Confirm existing notes and JSON import history remain intact.

## Behavior and recovery

- The server signs an RS256 JWT, authenticates the fixed repository installation and exchanges it for a short-lived token. It verifies the linked owner, configured numeric pins, permissions, private visibility and main branch. Credentials live only in the current server request. GitHub redirects are rejected.
- A scan reads Git metadata only. No source blobs, commit diffs or commit timestamps are downloaded. A changed HEAD triggers one pinned recursive tree request. Local path and blob comparisons detect additions, modifications, exact renames, removals and duplicate blobs. An edited rename with a different name and blob may be treated as a removal and addition. Git activity never counts as a solve.
- The scanner excludes empty blobs, links, hidden paths and unsupported file types. A truncated response, a malformed entry, more than 4,000 tree entries or more than 2,000 groups fails closed. A failed scan leaves the previous queue available. Scans share the 20-per-hour DSA limit and have a one-minute cooldown after success.
- Matching uses filename hints, catalog slugs and the current user's own records. Multiple variants share a review. Check names carefully, especially abbreviations or ambiguous matches. Missing difficulty requires a choice. Topics are left blank for new problems. Private notes and existing attempts are preserved. Use the regular DSA log to track additional attempts for solved problems.
- A version is required for every review. If another device wins, refresh first. The decision and manual attempt share one serializable transaction. Confirmation does not create a LeetCode submission. A repository sync never removes a solve.
- Disconnect removes the local queue and checkpoint. Disconnecting GitHub also clears the linked queue. Neither action uninstalls the app. To revoke GitHub access, uninstall it in GitHub Settings. To rotate keys, configure the new key, verify a scan and revoke the old key.
- Server route `GET /api/v1/repository` reads the saved review. `POST` accepts the strict operations in `shared/repository.ts`. Existing CSRF, session ownership and native header checks apply. Browser writes require the matching first-party origin and same-origin fetch metadata.

See GitHub's [App authentication guide](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app), [installation token exchange](https://docs.github.com/en/rest/apps/apps#create-an-installation-access-token-for-an-app) and [Git trees reference](https://docs.github.com/en/rest/git/trees).
