/**
 * `npm run dev:test-db` — run the dev server against the TEST database
 * (Neon branch devos-test) instead of the real one, e.g. to click through new
 * features without writing to real data.
 *
 * DATABASE_URL and DIRECT_URL are replaced by TEST_DATABASE_URL for the child
 * process only (Next.js never overrides variables that are already set).
 * Refuses to start if TEST_DATABASE_URL is missing or points at the real
 * database's endpoint. Prints no URLs.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

process.loadEnvFile(".env.local");
const { TEST_DATABASE_URL: test, DATABASE_URL: pooled, DIRECT_URL: direct } = process.env;
const host = (url) => new URL(url).hostname.replace("-pooler", "");

if (!test) {
  console.error("TEST_DATABASE_URL is not set in .env.local.");
  process.exit(1);
}
if ([pooled, direct].filter(Boolean).some((real) => real === test || host(real) === host(test))) {
  console.error("TEST_DATABASE_URL points at the real database. Refusing to start.");
  process.exit(1);
}

console.log("▶ Next.js server on the TEST database (devos-test). Real data is not used.");
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const built = process.argv[2] === "--built";
const child = spawn(process.execPath, [nextBin, built ? "start" : "dev", ...process.argv.slice(built ? 3 : 2)], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: test, DIRECT_URL: test },
});
child.on("exit", (code) => process.exit(code ?? 0));
