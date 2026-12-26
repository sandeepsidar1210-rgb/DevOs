# DevOS native client

See [Standalone Android builds](ANDROID.md) for APK and AAB instructions.

The root Next.js app remains the web client and the only backend. This sibling npm project has an independent lockfile, compiler and tests. Run installs from the checkout so Metro can read `../shared`. The native app supports existing email/password accounts. GitHub login and registration remain on web for this slice.

## Local Android development (PowerShell, Node 24)

Use the existing isolated test database configuration described in the root docs. An account in production alone will not exist on the test branch. Use the web UI to create an allowlisted test account if needed. Set the local Better Auth origin to http://localhost:3000. Never copy the backend environment into mobile.

From the root:

```powershell
npm.cmd ci
npm.cmd run dev:test-db
```

In a second terminal from the root, with one Android emulator or authorized device connected:

```powershell
Set-Location mobile
npm.cmd ci
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
npm.cmd start -- --localhost --go --android
```

Use Expo Go matching SDK 58 for development or `npm.cmd run android` for a local native build with the Android SDK and JDK. On macOS use `npm run ios` for the simulator. Development defaults to localhost. Release builds use the reviewed public HTTPS origin pinned in `production-origin.txt`. The origin is public. Do not include tokens or credentials.

## Verification

Run `npm.cmd test`, `npm.cmd run lint` and `npm.cmd run typecheck` inside mobile. The root has its own Vitest suite, including isolated integration tests when TEST_DATABASE_URL is configured.

Sign in with the existing test account. Verify the name and email match the web account, relaunch to check session restoration, sign out, and confirm Back cannot reopen the profile. Revoke the session from the server and verify a new profile request returns 401. Verify offline retries separately from invalid credentials.

## API contract

GET /api/v1/me validates the session on the server. Success returns only id, name, email and nullable image. Missing or revoked sessions return JSON 401. The web helper and API both call resolveSessionUser.

## Daily use

After sign-in, Today shows the account's day, rolling seven-day targets, recent coding sessions and goals. Account retains profile and sign-out. The four daily tabs use private, uncached JSON responses. Each active tab refreshes on focus, pull-down, a one-minute timer and related writes. To see changes in an already-open web page, refresh it.

| Path under /api/v1 | GET | POST operations |
| --- | --- | --- |
| today | Account timezone, goals, recent time and progress | |
| goals | Selected day and all-time completion totals | create, edit, complete |
| activity | Seven days of sessions, 91 days of totals and project choices | create, edit |
| dsa | Owned problems with status and ordered attempts | log, attempt, edit, revisit |

Goals and activity accept an optional date query in YYYY-MM-DD format. The default follows the web account timezone. A week is the seven calendar days through the selected date. Monthly time starts on the first day of that month. The chart includes synced entries, which remain read-only.

Native writes send JSON with X-DevOS-Client set to native. Better Auth checks the session cookie. The server derives ownership, rejects foreign browser origins, validates the shared contract and calls the web domain service. Keep one requestId per create form across retries. An edit includes the original editable fields in before. On a 409, close and reopen the editor to see the current server record. Writes require connectivity.

## Standalone QA checks

Build and install following [ANDROID.md](ANDROID.md). Preserve previous APKs in mobile/dist with unique filenames. Run the built web server from the root using `node scripts/dev-test-db.mjs --built -H 127.0.0.1 -p 3000` after a successful production build. Use `adb reverse tcp:3000 tcp:3000` for the selected test device.

1. Sign in with an isolated test account. Compare Today, Account and the web profile.
2. Create, edit and reopen a goal. Log coding time and update its minutes. Record and revise a DSA attempt. Refresh web and compare all three modules.
3. Make a second change in each web module and pull down on the corresponding Android tab. Edit an item on web while its mobile editor is open and verify the stale save is refused.
4. Force-stop and relaunch to check restoration. Remove the QA reverse rule briefly, verify the error, restore forwarding and retry. Sign out and verify Back cannot show account data.
