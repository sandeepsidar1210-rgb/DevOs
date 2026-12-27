import "server-only";
import { mobileAuth } from "@/lib/auth/mobile";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { isEmailAllowed, parseAllowlist, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth/policy";
import { accountSecurityOptions } from "@/lib/auth/security-options";
import { AUTH_RATE_LIMIT } from "@/lib/security/rate-limit-rules";
import { adoptDemoData } from "./adopt-demo-data";
import { getDb } from "./db";

/**
 * Better Auth configuration (server-only).
 *
 * Security choices (see docs/milestones/04-authentication.md):
 * - Sessions are database-backed: the cookie holds a random token that maps
 *   to a row in `sessions`. Signing out deletes the row, so the cookie dies.
 * - Sign-up is restricted to DEVOS_ALLOWED_EMAILS (fails closed when empty).
 * - Passwords are hashed by Better Auth (scrypt); we never see or store them.
 * - GitHub OAuth tokens are encrypted at rest (`encryptOAuthTokens`).
 * - Explicit account linking only: GitHub is attached to an existing account
 *   from Settings while signed in, and only if GitHub's email is verified and
 *   matches. "Continue with GitHub" never links by email on its own
 *   (prevents pre-registration account takeovers).
 * - Rate limiting is always on and stored in Postgres (`rate_limits`), so the
 *   limits hold across server instances (M10). Stricter on sign-in/sign-up.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See docs/AUTH-SETUP.md.`);
  return value;
}

/** True when both GitHub OAuth variables are configured. The sign-in page hides the button otherwise. */
export function isGitHubEnabled(): boolean {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

function createAuth(db: PrismaClient) {
  const secret = requireEnv("BETTER_AUTH_SECRET");
  if (secret.length < 32 || secret === "replace-with-a-long-random-secret") {
    throw new Error("BETTER_AUTH_SECRET must be your own random value of at least 32 characters. See docs/AUTH-SETUP.md.");
  }

  return betterAuth({
    appName: "DevOS",
    secret,
    baseURL: requireEnv("BETTER_AUTH_URL"),
    database: prismaAdapter(db, { provider: "postgresql" }),

    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      // Email verification is deferred until an email provider exists (decided in M4).
      requireEmailVerification: false,
      autoSignIn: true,
    },

    socialProviders: isGitHubEnabled()
      ? {
          github: {
            clientId: requireEnv("GITHUB_CLIENT_ID"),
            clientSecret: requireEnv("GITHUB_CLIENT_SECRET"),
            // Default GitHub scopes: read:user + user:email (read-only, no repo access).
          },
        }
      : {},

    // Explicit linking only. See lib/auth/security-options.ts for the full reasoning.
    account: {
      ...accountSecurityOptions,
      accountLinking: { ...accountSecurityOptions.accountLinking, trustedProviders: [...accountSecurityOptions.accountLinking.trustedProviders] },
    },

    rateLimit: {
      enabled: true,
      storage: "database",
      window: AUTH_RATE_LIMIT.window,
      max: AUTH_RATE_LIMIT.max,
      customRules: { ...AUTH_RATE_LIMIT.customRules },
    },

    databaseHooks: {
      user: {
        create: {
          // Runs for both email sign-up and first-time GitHub sign-in.
          before: async (user) => {
            if (!isEmailAllowed(user.email, parseAllowlist(process.env.DEVOS_ALLOWED_EMAILS))) {
              throw new APIError("FORBIDDEN", {
                message: "Sign-up is restricted. This email isn't on the DevOS allowlist.",
              });
            }
          },
          // The first real account takes over the seeded demo data (decided in M4).
          after: async (user) => {
            await adoptDemoData(user.id);
          },
        },
      },
    },

    // Lets Better Auth set cookies when its API is called from Server Actions / Server Components.
    disabledPaths: mobileAuth.disabledPaths,
    trustedOrigins: mobileAuth.trustedOrigins,
    plugins: [...mobileAuth.plugins, nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
/** One auth instance per Prisma client (each dev module graph has its own client, see db.ts). */
const globalForAuth = globalThis as unknown as { authInstances?: WeakMap<PrismaClient, { key: string; auth: Auth }> };

/** Changes whenever a setting baked into the instance changes (secret, URL, GitHub app). */
function configKey(): string {
  const e = process.env;
  return [e.BETTER_AUTH_SECRET, e.BETTER_AUTH_URL, e.GITHUB_CLIENT_ID, e.GITHUB_CLIENT_SECRET, e.DATABASE_URL].join("\u0000");
}

/**
 * Lazily created so `next build` doesn't need auth secrets or a database.
 * Cached on globalThis so dev hot reloads reuse one instance, and rebuilt
 * if `.env.local` changes while `next dev` runs (same reasoning as db.ts).
 * The allowlist is read on every sign-up, so editing it needs no rebuild.
 */
export function getAuth(): Auth {
  const key = configKey();
  const db = getDb();
  const instances = (globalForAuth.authInstances ??= new WeakMap());
  const cached = instances.get(db);
  // Reuse only if settings are unchanged AND it was built on the current Prisma client
  // (see db.ts), so Better Auth never keeps a client generated before the auth tables existed.
  if (cached && cached.key === key) return cached.auth;
  const auth = createAuth(db);
  instances.set(db, { key, auth });
  return auth;
}
