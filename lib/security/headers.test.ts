import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./headers";

const directives = (csp: string) => new Map(csp.split("; ").map((d) => { const [name, ...sources] = d.split(" "); return [name, sources]; }));

describe("security headers", () => {
  const prod = directives(contentSecurityPolicy(false));

  it("locks the production CSP to this origin", () => {
    expect(prod.get("default-src")).toEqual(["'self'"]);
    expect(prod.get("connect-src")).toEqual(["'self'"]);
    expect(prod.get("object-src")).toEqual(["'none'"]);
    expect(prod.get("frame-ancestors")).toEqual(["'none'"]);
    expect(prod.get("base-uri")).toEqual(["'self'"]);
    expect(prod.get("form-action")).toEqual(["'self'"]);
    expect(prod.has("upgrade-insecure-requests")).toBe(true);
  });

  it("never allows eval or third-party scripts in production", () => {
    expect(prod.get("script-src")).not.toContain("'unsafe-eval'");
    expect(prod.get("script-src")?.every((s) => s.startsWith("'"))).toBe(true);
  });

  it("allows eval and the hot-reload socket only in development", () => {
    const dev = directives(contentSecurityPolicy(true));
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(dev.get("connect-src")).toContain("ws:");
    expect(dev.has("upgrade-insecure-requests")).toBe(false);
  });

  it("sends HSTS, anti-framing and anti-sniffing headers in production", () => {
    const headers = new Map(securityHeaders(false).map((h) => [h.key, h.value]));
    expect(headers.get("Strict-Transport-Security")).toMatch(/max-age=\d{8,}/);
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(securityHeaders(true).some((h) => h.key === "Strict-Transport-Security")).toBe(false);
  });
});
