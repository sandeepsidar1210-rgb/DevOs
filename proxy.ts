import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic auth check (Next 16 "proxy", formerly middleware).
 *
 * If a page request arrives with NO session cookie at all, redirect to
 * /sign-in before rendering anything. This only looks for the cookie; it
 * never touches the database, because the proxy runs on every navigation
 * and prefetch. The real check (is the session valid and unexpired?) is
 * `getCurrentUserId()` in the Data Access Layer.
 *
 * Deliberately does NOT redirect signed-in users away from /sign-in: a
 * stale cookie would otherwise bounce between /sign-in and the app forever.
 * The sign-in page validates the session itself instead.
 */
export function proxy(request: NextRequest) {
  // Only intercept page navigations. Server Action POSTs and data requests
  // must reach the app, which answers them with a proper auth response.
  if (request.nextUrl.pathname.startsWith("/api/v1/") || request.method !== "GET" || request.headers.has("next-action")) return NextResponse.next();

  if (getSessionCookie(request)) return NextResponse.next();

  const signIn = new URL("/sign-in", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") signIn.searchParams.set("next", next);
  return NextResponse.redirect(signIn);
}

export const config = {
  // Everything except the auth pages, Better Auth's API, the public health check, Next internals and static files.
  matcher: ["/((?!sign-in|sign-up|api/v1(?:/|$)|api/auth|api/health$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
