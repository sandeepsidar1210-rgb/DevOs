// Shared by the Node app, maintenance scripts and Prisma CLI. Never edit the
// environment in place: the two PostgreSQL drivers interpret SSL differently.
function postgresUrl(value: string) {
  if (!URL.canParse(value)) throw new Error("Invalid PostgreSQL connection configuration.");
  const url = new URL(value);
  if (!["postgresql:", "postgres:"].includes(url.protocol) || !url.hostname) {
    throw new Error("Expected a PostgreSQL hostname.");
  }
  url.searchParams.delete("ssl");
  url.searchParams.delete("uselibpqcompat");
  return url;
}

export function postgresOptions(value: string) {
  const url = postgresUrl(value);
  url.searchParams.set("sslmode", "verify-full");
  url.searchParams.delete("sslaccept");
  return {
    connectionString: url.href,
    enableChannelBinding: url.searchParams.get("channel_binding") !== "disable",
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  };
}

export function prismaCliUrl(value: string | undefined) {
  if (!value) return undefined;
  // The Prisma 7.10 schema engine falls back to "prefer" for verify-full.
  const url = postgresUrl(value);
  url.searchParams.set("sslmode", "require");
  url.searchParams.set("sslaccept", "strict");
  return url.href;
}

export function endpointHost(value: string): string {
  return postgresUrl(value).hostname.toLowerCase().replace(/\.$/, "").replace("-pooler.", ".");
}
