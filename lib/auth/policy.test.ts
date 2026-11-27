import { describe, expect, it } from "vitest";
import { isEmailAllowed, parseAllowlist, safeNextPath } from "./policy";

describe("parseAllowlist / isEmailAllowed", () => {
  const list = parseAllowlist(" Me@Example.com , ,friend@test.dev ");

  it("normalises entries", () => expect([...list]).toEqual(["me@example.com", "friend@test.dev"]));
  it("matches case-insensitively and ignores surrounding spaces", () => {
    expect(isEmailAllowed("  ME@example.COM ", list)).toBe(true);
    expect(isEmailAllowed("stranger@example.com", list)).toBe(false);
  });
  it("fails closed when the allowlist is empty or missing", () => {
    expect(isEmailAllowed("me@example.com", parseAllowlist(undefined))).toBe(false);
    expect(isEmailAllowed("me@example.com", parseAllowlist(""))).toBe(false);
  });
  it("never allows the seeded demo user's email", () => {
    expect(isEmailAllowed("demo@devos.local", parseAllowlist("demo@devos.local"))).toBe(false);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/projects", "/projects"],
    ["/dsa?difficulty=Hard", "/dsa?difficulty=Hard"],
    [null, "/"],
    ["", "/"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/sign-in", "/"],
    ["/api/auth/sign-out", "/"],
    ["/proj\nects", "/"],
  ])("%s → %s", (input, expected) => expect(safeNextPath(input)).toBe(expected));
});
