import { describe, expect, it } from "vitest";
import { Client } from "pg";
import { postgresOptions, prismaCliUrl } from "./postgres";

const original = "postgresql://dev%40os:p%2Fa%3F%26@branch.example:5433/db?sslmode=require&channel_binding=require&schema=qa";

describe("PostgreSQL driver settings", () => {
  it("keeps the authority, channel binding and non-TLS options intact for both drivers", () => {
    const input = new URL(original);
    const runtime = postgresOptions(original);
    const nodeUrl = new URL(runtime.connectionString);
    const cli = new URL(prismaCliUrl(runtime.connectionString)!);
    for (const url of [nodeUrl, cli]) {
      expect([url.host, url.username, url.password, url.pathname]).toEqual([input.host, input.username, input.password, input.pathname]);
      expect(url.searchParams.get("channel_binding")).toBe("require");
      expect(url.searchParams.get("schema")).toBe("qa");
    }
    expect(nodeUrl.searchParams.get("sslmode")).toBe("verify-full");
    expect(cli.searchParams.get("sslmode")).toBe("require");
    expect(cli.searchParams.get("sslaccept")).toBe("strict");
    expect(postgresOptions(cli.href)).toEqual(runtime);
    expect(runtime).toMatchObject({ connectionTimeoutMillis: 5000, keepAlive: true, enableChannelBinding: true });
    expect(prismaCliUrl(undefined)).toBeUndefined();
  });

  it("overrides conflicting SSL switches without disabling certificate or hostname validation", () => {
    const config = postgresOptions(original + "&sslmode=disable&ssl=no-verify&sslaccept=accept_invalid_certs&uselibpqcompat=true");
    const settings = new URL(config.connectionString).searchParams;
    expect(settings.getAll("sslmode")).toEqual(["verify-full"]);
    expect(settings.has("sslaccept")).toBe(false);
    const { ssl } = new Client(config);
    expect(ssl).toBeTruthy();
    expect(ssl).not.toMatchObject({ rejectUnauthorized: false });
    expect(ssl).not.toHaveProperty("checkServerIdentity");
  });

  it("does not print malformed connection input", () => {
    expect(() => postgresOptions("invalid:private-credential")).toThrow("Expected a PostgreSQL hostname.");
    expect(() => postgresOptions("private-credential")).toThrow("Invalid PostgreSQL connection configuration.");
  });
});
