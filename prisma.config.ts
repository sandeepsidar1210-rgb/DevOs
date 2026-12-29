import { defineConfig } from "prisma/config";
import { prismaCliUrl } from "./lib/postgres";

/**
 * Prisma CLI configuration (Prisma 7).
 *
 * Next.js loads `.env.local` for the app, but the Prisma CLI runs outside
 * Next, so we load it here with Node's built-in `process.loadEnvFile`
 * (no `dotenv` dependency needed). Missing files are fine — CI and hosting
 * platforms provide real environment variables instead.
 */
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File doesn't exist — skip.
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct (non-pooled) connection; the app uses the pooled DATABASE_URL.
    url: prismaCliUrl(process.env.DIRECT_URL ?? process.env.DATABASE_URL),
    shadowDatabaseUrl: prismaCliUrl(process.env.SHADOW_DATABASE_URL),
  },
});
