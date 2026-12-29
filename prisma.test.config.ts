import { defineConfig } from "prisma/config";
import { endpointHost, prismaCliUrl } from "./lib/postgres";

/**
 * Prisma CLI config for the TEST database (Neon branch `devos-test`).
 *
 * Use with `--config prisma.test.config.ts`, e.g.
 *   npx prisma migrate deploy --config prisma.test.config.ts
 *
 * It reads ONLY `TEST_DATABASE_URL` and refuses to load if that URL is
 * missing or equals the real DATABASE_URL / DIRECT_URL, so a test command
 * can never migrate or reset the real database by mistake.
 */
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // optional
  }
}

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("TEST_DATABASE_URL is not set. See docs/milestones/05-plan.md (decision 3).");
if ([process.env.DATABASE_URL, process.env.DIRECT_URL].some(url => url && endpointHost(url) === endpointHost(testUrl))) {
  throw new Error("TEST_DATABASE_URL must point to the test branch, not the real database.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: prismaCliUrl(testUrl) },
});
