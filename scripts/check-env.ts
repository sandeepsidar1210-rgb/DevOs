/**
 * `npm run check:env` — check the production configuration before deploying
 * (the same check a production server runs at start-up, see instrumentation.ts).
 * Reads the real environment, plus .env.production.local / .env.local if present.
 * Prints problems only, never values. Exit code 1 if anything would block start-up.
 */
import { checkEnvironment } from "../lib/security/env-check";

for (const file of [".env.production.local", ".env.local"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // optional
  }
}

const problems = checkEnvironment(process.env);
for (const p of problems) console.log(`${p.level === "error" ? "✗" : "!"} ${p.message}`);
const errors = problems.filter((p) => p.level === "error").length;
console.log(errors ? `\n${errors} problem(s) would stop a production server from starting.` : "\n✓ Configuration is valid for production.");
process.exit(errors ? 1 : 0);
