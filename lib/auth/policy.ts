import { DEMO_USER_EMAIL } from "@/lib/server/demo-user";

/**
 * Pure, testable auth rules. No framework or database imports.
 * The seeded demo user's email can never be registered.
 */

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

/** `" A@x.com , b@y.com "` → `{"a@x.com", "b@y.com"}` (trimmed, lower-cased, empties dropped). */
export function parseAllowlist(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0),
  );
}

/**
 * Whether `email` may create an account. An empty allowlist allows nobody:
 * failing closed is safer than accidentally opening sign-up to everyone.
 */
export function isEmailAllowed(email: string, allowlist: Set<string>): boolean {
  const normalized = email.trim().toLowerCase();
  if (normalized === DEMO_USER_EMAIL) return false;
  return allowlist.has(normalized);
}

/**
 * Where to send the user after signing in. Only same-site relative paths
 * are allowed; anything else (absolute URLs, protocol-relative `//evil.com`,
 * backslash tricks) falls back to the dashboard. Prevents open redirects.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f]/.test(raw)) return "/";
  if (raw.startsWith("/sign-in") || raw.startsWith("/sign-up") || raw.startsWith("/api/")) return "/";
  return raw;
}
