import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/server/auth";

/**
 * Better Auth's HTTP API: sign-in, sign-up, sign-out, session lookup and the
 * GitHub OAuth callback (/api/auth/callback/github) all live under /api/auth/*.
 * The auth instance is created on the first request, not at build time.
 */
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
