import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { postgresOptions } from "@/lib/postgres";
import { reportError } from "./monitoring";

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

/**
 * One cached client PER generated PrismaClient class.
 * - After `prisma generate`, hot reload loads a NEW class; an instance of the
 *   old class doesn't know the new models (Better Auth's adapter reads the data
 *   model), so a new class gets a new client.
 * - `next dev` bundles server code into several module graphs (pages, route
 *   handlers…), each with its OWN copy of the class. With a single shared
 *   slot they evicted each other and ended a pool other requests were still
 *   using ("Cannot use a pool after calling end on the pool"). Keyed by class,
 *   each graph keeps its client and never closes another's.
 * A client of a stale class is simply left idle (pg closes idle connections).
 */
const globalForPrisma = globalThis as unknown as { prismaClients?: Map<typeof PrismaClient, CachedClient> };

function createClient(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({
    ...postgresOptions(connectionString),
    max: 4,
    idleTimeoutMillis: 90_000,
    allowExitOnIdle: true,
  }, {
    onPoolError: error => void reportError(error, { source: "db:pool" }),
    onConnectionError: error => void reportError(error, { source: "db:connection" }),
  });
  // Never let Prisma print raw messages, parameters or source excerpts.
  // Callers report the structured error with its code and model.
  const client = new PrismaClient({
    adapter,
    log: [{ emit: "event", level: "error" }, ...(process.env.NODE_ENV === "development" ? ["warn" as const] : [])],
  });
  client.$on("error", event => {
    const operation = event.message.match(/\b(\w+\.\w+)\(\)\x60 invocation/)?.[1];
    console.error(JSON.stringify({ devos: "prisma", time: event.timestamp, operation }));
  });
  return client;
}

export function getDb(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and follow docs/DATABASE-SETUP.md.");
  }

  const clients = (globalForPrisma.prismaClients ??= new Map());
  const cached = clients.get(PrismaClient);
  if (cached?.url === url) return cached.client;

  if (cached) {
    // DATABASE_URL changed while running (dev only): this graph's old pool is no longer used.
    void cached.client.$disconnect().catch(() => {});
  }
  const client = createClient(url);
  clients.set(PrismaClient, { url, client });
  return client;
}
