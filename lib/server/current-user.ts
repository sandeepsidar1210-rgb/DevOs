import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "./auth";

import type { Profile } from "@/shared/profile";
export type CurrentUser = Profile;

/**
 * Data Access Layer: the single place that decides who the current user is.
 *
 * - Reads the session cookie and validates it against the `sessions` table
 *   via Better Auth, so an expired or revoked session is rejected even if the
 *   browser still sends the cookie. (The proxy's cookie check is only an
 *   optimistic shortcut; this is the real check.)
 * - `headers()` makes callers request-time: user data is never prerendered.
 * - `cache()` dedupes the lookup within one request (layout + page + actions).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Read the request FIRST. During `next build`, headers() is where prerendering
  // stops, so the auth instance (secrets, database) is never created at build time.
  // `getAuth().api.getSession({ headers: await headers() })` would call getAuth()
  // before the await and break the build.
  const requestHeaders = await headers();
  // With Partial Prefetching, Next may PRE-render with request headers available
  // (a runtime prefetch). Creating the auth instance uses random values, which
  // that prerender forbids; `connection()` makes the session check truly per-request.
  await connection();
  return resolveSessionUser(requestHeaders);
});

/** Shared by web and API. Only return the authenticated account. */
export async function resolveSessionUser(requestHeaders: Headers): Promise<CurrentUser | null> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, name, email, image: image ?? null };
}

/**
 * The signed-in user's id, or a redirect to /sign-in.
 * Every query and Server Action scopes its data with this id.
 */
export const getCurrentUserId = cache(async (): Promise<string> => {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user.id;
});
