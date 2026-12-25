# Standalone Android builds

Run commands from `mobile` with Node 24, JDK 17 (set JAVA_HOME to its installation folder), Android SDK platform 37.0, Build Tools 37.0.0, NDK 27.1.12297006, CMake and platform tools. Set ANDROID_HOME on non-Windows machines. Install dependencies with `npm ci`. Gradle, Maven and Android repository downloads require network access for a cold build. Expo prebuild manages the ignored native project. Keep native changes in the config plugin and scripts.

## Local verification

This is an arm64-v8a device-only QA variant for the OPPO and other compatible phones. Release builds retain the full Expo ABI set. It embeds Hermes and JS, uses the generated debug signing certificate and installs separately as `com.devos.app.qa`. No Metro or Expo Go is required. The isolated backend still needs to be running. Never forward this variant to a production server.

1. From the repository root with a current Next.js build, run `node scripts/dev-test-db.mjs --built -H 127.0.0.1 -p 3000`. Confirm its test database banner. This runs Next.js in production mode with the isolated test database. For web development, `npm run dev:test-db` is an alternative. Use only one server on this port.
2. In mobile, run `npm run apk:qa`. The command verifies the embedded bundle, scans for private values, verifies the signature and lists the packaged permissions. Use Node 24 with JAVA_HOME pointing at JDK 17.
3. Run `adb reverse tcp:3000 tcp:3000` for the connected phone.
4. Install with `adb install -r android/app/build/outputs/apk/qa/app-qa.apk`.
5. Open DevOS QA. Sign in using an existing test account and verify the displayed email matches the test web app.
6. Run `adb shell am force-stop com.devos.app.qa`, reopen from the launcher and confirm the same profile appears without another password prompt.
7. Sign out, force-stop, reopen and confirm the sign-in screen returns. Do not capture passwords in screenshots or logs.

Do not distribute the QA APK. USB reverse forwarding stops when the device disconnects. Reconnect with the same adb reverse command. To test recovery, remove only that forward with `adb reverse --remove tcp:3000`, force-stop and reopen DevOS QA, then restore the forward and press Retry.

## Installing a future release

After the production build passes the checks below, send the signed app-release.apk and SHA-256 checksum privately to a tester. They can open it in Android Files and allow installation from that source if prompted. Revoke the installation permission afterward. No Expo app, USB connection or Metro process is needed. Each tester must have their own allowed email. Register on the production web sign-up page and use the same email and password on the phone. GitHub-only login and registration are currently web features.

## Distribution

The release ID is `com.devos.app`. Verify availability in Play Console before distributing. The existing Better Auth scheme remains `com.devos.mobile`.

After the backend is live, verify its HTTPS origin serves the same production web app and /api/v1/me, that unauthenticated profile requests return JSON 401, and that the host uses the production database. Replace PENDING in production-origin.txt with the reviewed public HTTPS origin without a path or trailing slash. Never put database URLs or credentials in the mobile workspace.

Create a private upload keystore outside the repo with keytool or Android Studio. Back it up securely. Configure `~/.devos/android.properties` readable only by your account with storeFile (absolute path, forward slashes), storePassword, keyAlias and keyPassword. Never commit or distribute this file or the key. The build must use the same signing identity for future sideloaded updates. Plan the Play signing identity before the first public APK if users will move to store updates.

- `npm run apk` builds android/app/build/outputs/apk/release/app-release.apk.
- `npm run aab` builds android/app/build/outputs/bundle/release/app-release.aab for Google Play.
- Use these scripts for distribution. They reject an unconfigured origin, remove Expo public overrides, and scan the archive for the expected backend, development files and known secret markers. This scan supplements manual review.
- Verify the APK with Android Build Tools `apksigner verify --verbose --print-certs` and `aapt dump permissions`. Record the file size and SHA-256 checksum. Verify physical device login, relaunch and logout before sharing.
- Increase android.versionCode in app.json for each Play submission. Share only the tested, signed release APK, never the AAB, keystore or QA artifact.
