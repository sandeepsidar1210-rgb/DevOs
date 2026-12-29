import { existsSync, readFileSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { parseEnv } from "node:util";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { apiOrigin } from "../src/lib/origin.ts";

const target = process.argv[2];
if (!["qa","apk","aab"].includes(target)) throw Error("Expected qa, apk or aab");
const qa = target === "qa";
const bundle = target === "aab";
const pinned = readFileSync("production-origin.txt", "utf8").trim();
if (!qa && pinned === "PENDING") throw Error("Production is not deployed. Pin the live HTTPS backend in production-origin.txt first.");
const origin = qa ? "http://localhost:3000" : apiOrigin(pinned, false);
if (!qa && origin !== pinned) throw Error("Use a canonical production origin without a trailing slash.");
if (!qa && !existsSync(resolve(homedir(), ".devos/android.properties")))
  throw Error("Configure the private Android signing file first.");
const env = { ...process.env, NODE_ENV: "production", EXPO_NO_DOTENV: "1", DEVOS_ANDROID_TARGET: target };
for (const key in env) if (/^(EXPO_PUBLIC_|DATABASE_URL|DIRECT_URL|TEST_DATABASE_URL|BETTER_AUTH_|DSA_GITHUB_|GITHUB_CLIENT_|ANTHROPIC_|DEVOS_ERROR_)/.test(key)) delete env[key];
env.EXPO_PUBLIC_API_URL = origin;
if (qa) env.EXPO_PUBLIC_DEVOS_QA = "1";
const win = process.platform === "win32";
if (win) env.ANDROID_HOME ??= resolve(env.LOCALAPPDATA, "Android/Sdk");

function run(command, args, cwd = ".", input) {
  const result = spawnSync(command, args, { cwd, env, input, stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"] });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(process.execPath, ["node_modules/expo/bin/cli", "prebuild", "--platform", "android", "--no-install"]);
const wrapper = "android/gradle/wrapper/gradle-wrapper.properties";
writeFileSync(wrapper, readFileSync(wrapper, "utf8").replace(/networkTimeout=\d+/, "networkTimeout=120000"));
const qaDir = "android/app/src/qa";
mkdirSync(qaDir + "/res/values", { recursive: true });
writeFileSync(qaDir + "/res/values/strings.xml", '<resources><string name="app_name">DevOS QA</string></resources>');
mkdirSync(qaDir + "/res/xml", { recursive: true });
writeFileSync(qaDir + "/res/xml/qa_network.xml", '<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">localhost</domain></domain-config></network-security-config>');
writeFileSync(qaDir + "/AndroidManifest.xml", '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:networkSecurityConfig="@xml/qa_network"/></manifest>');
const task = bundle ? "bundleRelease" : qa ? "assembleQa" : "assembleRelease";
run(win ? "cmd.exe" : "./gradlew", [...(win ? ["/d","/c","gradlew.bat"] : []), ":app:" + task, "--no-daemon", "--max-workers=2", ...(qa ? ["-PreactNativeArchitectures=arm64-v8a"] : [])], "android");
const variant = qa ? "qa" : "release";
const file = resolve("android/app/build/outputs", bundle ? "bundle" : "apk", variant, "app-" + variant + (bundle ? ".aab" : ".apk"));
// Compare locally after packaging. Never pass backend values to Gradle, Metro or argv.
const names = ["DATABASE_URL","DIRECT_URL","TEST_DATABASE_URL","BETTER_AUTH_SECRET","GITHUB_CLIENT_SECRET","DSA_GITHUB_PRIVATE_KEY","ANTHROPIC_API_KEY","DEVOS_ERROR_WEBHOOK_URL"];
const sources = [process.env, ...["../.env.local", "../.env.production.local"].filter(existsSync).map(path => parseEnv(readFileSync(path, "utf8")))];
const secrets = sources.flatMap(source => names.map(key => source[key]).filter(Boolean));
run("java", ["scripts/VerifyArchive.java", file, target], ".", secrets.join("\n"));
if (!bundle) {
  const tools = resolve(env.ANDROID_HOME || env.ANDROID_SDK_ROOT, "build-tools/37.0.0");
  const signer = resolve(tools, "lib/apksigner.jar");
  run("java", ["-jar", signer, "verify", "--verbose", "--print-certs", file]);
  run(resolve(tools, win ? "aapt.exe" : "aapt"), ["dump", "permissions", file]);
}
console.log(file, statSync(file).size, "bytes");
