import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTestDatabaseUrl } from "./test-database";

// Fake URLs only; .env.local is NOT read in these tests.
const MAIN_POOLED = "postgresql://u:p@ep-main-thing-pooler.example.neon.tech/neondb";
const MAIN_DIRECT = "postgresql://u:p@ep-main-thing.example.neon.tech/neondb";
const BRANCH = "postgresql://u:p@ep-branch-other.example.neon.tech/neondb";

describe("resolveTestDatabaseUrl (refuses the real database)", () => {
  let saved: NodeJS.ProcessEnv;
  beforeEach(() => {
    saved = { ...process.env };
    vi.spyOn(process, "loadEnvFile").mockImplementation(() => {});
    process.env.DATABASE_URL = MAIN_POOLED;
    process.env.DIRECT_URL = MAIN_DIRECT;
  });
  afterEach(() => {
    process.env = saved;
    vi.restoreAllMocks();
  });

  it("returns null when no test database is configured (suites skip)", () => {
    delete process.env.TEST_DATABASE_URL;
    expect(resolveTestDatabaseUrl()).toBeNull();
  });

  it("returns a separate branch URL", () => {
    process.env.TEST_DATABASE_URL = BRANCH;
    expect(resolveTestDatabaseUrl()).toBe(BRANCH);
  });

  it.each([
    ["the pooled main URL", MAIN_POOLED],
    ["the same endpoint with different TLS and casing", "postgresql://user@EP-MAIN-THING.EXAMPLE.NEON.TECH./db?sslmode=verify-full"],
    ["the direct main URL", MAIN_DIRECT],
    ["the main endpoint with another database name", "postgresql://x:y@ep-main-thing.example.neon.tech/other"],
  ])("throws for %s", (_, url) => {
    process.env.TEST_DATABASE_URL = url;
    expect(() => resolveTestDatabaseUrl()).toThrow(/real database/);
  });
});
