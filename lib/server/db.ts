import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

/**
 * The Prisma client (server-only).
 *
 * - `import "server-only"` makes the build fail if a Client Component ever
 *   imports this file, so the connection string can't leak to the browser.
 * - Prisma 7 talks to Postgres through a driver adapter (`pg` here) using
 *   the *pooled* DATABASE_URL.
 * - Created lazily on first use, so `next build` works without database
 *   credentials (pages read data at request time, not build time).
 * - In development, Next's hot reload re-imports modules; caching the client
 *   on `globalThis` avoids opening a new pool on every edit. The cache also
 *   remembers which URL it was built with: if `.env.local` changes while
 *   `next dev` is running, the old client is closed and a new one created.
 *   (Without this, a client built from an earlier value of DATABASE_URL
 *   would keep being reused until the dev server restarted.)
 */

interface CachedClient {
  url: string;
  client: PrismaClient;
}

const globalForPrisma = globalThis as unknown as { prismaCache?: CachedClient };

function createClient(connectionString: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export function getDb(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and follow docs/DATABASE-SETUP.md.");
  }

  const cached = globalForPrisma.prismaCache;
  if (cached?.url === url) return cached.client;

  if (cached) {
    // The URL changed (dev only in practice): close the old pool in the background.
    void cached.client.$disconnect().catch(() => {});
  }
  const client = createClient(url);
  globalForPrisma.prismaCache = { url, client };
  return client;
}
