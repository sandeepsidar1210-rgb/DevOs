import { describe, expect, it, vi } from "vitest";
import { pathOnly, redact } from "./redact";

vi.mock("server-only", () => ({}));
const { buildErrorReport } = await import("@/lib/server/monitoring");

describe("redact", () => {
  it.each([
    ["a connection string", "connect failed: postgresql://devos:s3cretPass@ep-x-pooler.neon.tech/neondb?sslmode=require", "s3cretPass"],
    ["a PostgreSQL URL without userinfo", "failed at postgresql://db.example.com/app", "db.example.com"],
    ["a URL query", "retry /report?search=private-data&from=today", "private-data"],
    ["an access token", '{"access_token":"private-value"}', "private-value"],
    ["an Anthropic key", "bad key sk-ant-api03-AbCdEf123456", "sk-ant-api03-AbCdEf123456"],
    ["a GitHub token", "token gho_abcdefghijklmnopqrstuvwxyz0123", "gho_abcdefghijklmnopqrstuvwxyz0123"],
    ["a bearer header", "Authorization: Bearer abc.def.ghi", "abc.def.ghi"],
    ["a password field", 'body {"password":"hunter22"}', "hunter22"],
    ["an email", "Unique constraint failed for user@example.com", "user@example.com"],
  ])("removes %s", (_, text, secret) => {
    expect(redact(text)).not.toContain(secret);
  });

  it("keeps ordinary messages and caps length", () => {
    expect(redact("Record to update not found.")).toBe("Record to update not found.");
    expect(redact("x".repeat(5000)).length).toBeLessThanOrEqual(1001);
  });

  it("drops query strings from paths", () => {
    expect(pathOnly("/dsa?q=secret#x")).toBe("/dsa");
    expect(pathOnly("/reports")).toBe("/reports");
  });
});

describe("error reports", () => {
  it("contain no secrets, query string or stack", () => {
    const error = Object.assign(new Error("failed for a@b.co via postgresql://u:pw@h/db"), { digest: "123" });
    const report = buildErrorReport(error, { source: "render", path: "/mentor?token=abc", method: "GET" }, new Date(0));
    const text = JSON.stringify(report);
    expect(text).not.toMatch(/a@b\.co|pw@|token=abc|at \w+ \(/);
    expect(report).toMatchObject({ devos: "error", source: "render", name: "Error", digest: "123", path: "/mentor" });
  });

  it("accept non-Error values", () => {
    expect(buildErrorReport("boom", { source: "x" }).message).toBe("boom");
    expect(buildErrorReport({ name: "APIError", message: "Claude API error 500" }, { source: "x" })).toMatchObject({ name: "APIError", message: "Claude API error 500" });
  });
});
