import { describe, expect, it } from "vitest";
import { checkEnvironment } from "./env-check";

const good = {
  DATABASE_URL: "postgresql://u:p@ep-x-pooler.neon.tech/neondb?sslmode=require",
  BETTER_AUTH_SECRET: "a".repeat(40),
  BETTER_AUTH_URL: "https://devos.example.com",
  DEVOS_ALLOWED_EMAILS: "me@example.com",
  ANTHROPIC_API_KEY: "set",
  DEVOS_ERROR_WEBHOOK_URL: "https://hooks.example.com/x",
};
const errors = (env: Record<string, string | undefined>) => checkEnvironment(env).filter((p) => p.level === "error").map((p) => p.message);

describe("production environment check", () => {
  it("accepts a complete configuration", () => {
    expect(checkEnvironment(good)).toEqual([]);
  });

  it.each([
    ["no database", { DATABASE_URL: undefined }, /DATABASE_URL/],
    ["a database without TLS", { DATABASE_URL: "postgresql://u:p@db.example.com/devos" }, /TLS/],
    ["a short secret", { BETTER_AUTH_SECRET: "short" }, /BETTER_AUTH_SECRET/],
    ["the template secret", { BETTER_AUTH_SECRET: "replace-with-a-long-random-secret" }, /BETTER_AUTH_SECRET/],
    ["plain http", { BETTER_AUTH_URL: "http://devos.example.com" }, /https/],
    ["half a GitHub app", { GITHUB_CLIENT_ID: "id" }, /GITHUB_CLIENT_SECRET/],
    ["an http webhook", { DEVOS_ERROR_WEBHOOK_URL: "http://hooks.example.com" }, /WEBHOOK/],
  ])("refuses %s", (_, change, message) => {
    expect(errors({ ...good, ...change }).join(" ")).toMatch(message);
  });

  it("allows http on localhost (local production check)", () => {
    expect(errors({ ...good, BETTER_AUTH_URL: "http://localhost:3000" })).toEqual([]);
  });

  it("only warns about optional features", () => {
    const problems = checkEnvironment({ ...good, ANTHROPIC_API_KEY: "", DEVOS_ERROR_WEBHOOK_URL: undefined, DEVOS_ALLOWED_EMAILS: "" });
    expect(problems.length).toBe(3);
    expect(problems.every((p) => p.level === "warning")).toBe(true);
  });

  it("never includes values in messages", () => {
    const text = JSON.stringify(checkEnvironment({ ...good, BETTER_AUTH_SECRET: "tooShortSecretValue", DATABASE_URL: "postgresql://u:hunter2@db/x" }));
    expect(text).not.toMatch(/tooShortSecretValue|hunter2/);
  });
});
