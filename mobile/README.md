# DevOS native client

See [Standalone Android builds](ANDROID.md) for APK and AAB instructions.

The root Next.js app remains the web client and the only backend. This sibling npm project has an independent lockfile, compiler and tests. Run installs from the checkout so Metro can read `../shared/profile.ts`. The native app supports existing email/password accounts. GitHub login and registration remain on web for this slice.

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

Run `npm.cmd test` and `npm.cmd run typecheck` inside mobile. The root has its own Vitest suite, including isolated integration tests when TEST_DATABASE_URL is configured.

Sign in with the existing test account. Verify the name and email match the web account, relaunch to check session restoration, sign out, and confirm Back cannot reopen the profile. Revoke the session from the server and verify a new profile request returns 401. Verify offline retries separately from invalid credentials.

## API contract

GET /api/v1/me validates the session on the server. Success returns only id, name, email and nullable image. Missing or revoked sessions return JSON 401. The web helper and API both call resolveSessionUser. Existing web mutations stay in place until their corresponding mobile feature is introduced. Extract each mutation into a server-only service shared by its two adapters then.
