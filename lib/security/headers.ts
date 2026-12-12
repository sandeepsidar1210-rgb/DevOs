/**
 * Security headers for every response (M10), applied in next.config.ts.
 *
 * CSP choice: DevOS uses Cache Components, so page shells are prerendered.
 * Per-request nonces can't reach a prerendered shell (Next's CSP guide), so
 * the policy is static. Next's inline hydration scripts then need
 * `'unsafe-inline'` for scripts. Everything else is locked to this origin:
 *  - no third-party scripts, frames, plugins or form targets;
 *  - `connect-src 'self'`, so even injected script can't send data elsewhere
 *    (GitHub and Claude are only called from the server);
 *  - React escapes all rendered text and the app renders no user HTML, which
 *    is the main XSS defence this policy backs up.
 */

export interface Header {
  key: string;
  value: string;
}

/** Images: own files, generated charts, and GitHub avatars (Better Auth stores the profile picture URL). */
const IMG_SOURCES = ["'self'", "data:", "blob:", "https://avatars.githubusercontent.com"];

export function contentSecurityPolicy(isDev: boolean): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // React needs eval only in development (debug stacks); never in production.
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    // Radix and Recharts set inline style attributes.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": IMG_SOURCES,
    // next/font self-hosts Geist, so fonts come from this origin.
    "font-src": ["'self'", "data:"],
    // Dev needs a websocket for hot reload.
    "connect-src": ["'self'", ...(isDev ? ["ws:", "wss:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "media-src": ["'none'"],
    "object-src": ["'none'"],
    "frame-src": ["'none'"],
    "child-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    // Sign-in with GitHub is a redirect started by Better Auth, not a form post to GitHub.
    "form-action": ["'self'"],
  };
  const policy = Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(" ")}`);
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(isDev: boolean): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    // Two years, subdomains included. Browsers ignore it on plain-HTTP localhost.
    ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
}

/** Signed-in data must never be stored by shared caches. Applied to the auth and mentor APIs. */
export const PRIVATE_NO_STORE: Header = { key: "Cache-Control", value: "private, no-store" };
