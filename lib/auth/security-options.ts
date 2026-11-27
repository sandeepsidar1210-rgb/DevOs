/**
 * Account-security settings passed to Better Auth (`account` option).
 *
 * Kept in a plain module (not `server-only`) so unit tests can import the
 * exact object the server uses and fail if anyone weakens it.
 *
 * How GitHub gets attached to an existing DevOS user (EXPLICIT linking only):
 *   1. The user signs in with email + password (proves they own the account).
 *   2. Settings → "Connect GitHub" calls `authClient.linkSocial()`.
 *   3. Better Auth's link handler (better-auth/dist/oauth2/link-account.mjs)
 *      refuses unless ALL of these hold:
 *        - the session that started the link is still valid,
 *        - GitHub reports the email as VERIFIED (GitHub isn't a trusted provider),
 *        - the GitHub email equals the DevOS account email (case-insensitive),
 *        - that GitHub identity isn't already linked to another user.
 *      On success it adds one `accounts` row with the EXISTING user's id;
 *      the user row and all their data are untouched.
 *   4. From then on, "Continue with GitHub" finds the linked identity and signs
 *      in as that user, so both sign-in methods work.
 *
 * What is deliberately OFF:
 *   - Implicit linking: "Continue with GitHub" on the sign-in page never
 *     attaches itself to an existing account by email. Better Auth would also
 *     refuse because local emails aren't verified yet (`requireLocalEmailVerified`,
 *     on by default and becoming mandatory upstream). This blocks
 *     pre-registration account takeovers.
 *   - Trusted providers: an empty list means a provider's email must always be
 *     verified; nothing skips that check.
 *   - Linking a different email, and unlinking the last sign-in method.
 */
export const accountSecurityOptions = {
  encryptOAuthTokens: true,
  accountLinking: {
    enabled: true,
    disableImplicitLinking: true,
    trustedProviders: [] as string[],
    allowDifferentEmails: false,
    allowUnlinkingAll: false,
    // Don't overwrite the user's name/avatar with GitHub's profile on link.
    updateUserInfoOnLink: false,
  },
} as const;

/** Sign-in methods a user may have. `credential` is Better Auth's id for email + password. */
export type ProviderId = "credential" | "github";

/**
 * Whether a provider can be disconnected: never the last remaining method,
 * so a user can't lock themselves out. (Better Auth enforces the same rule
 * server-side via `allowUnlinkingAll: false`; this drives the UI.)
 */
export function canUnlink(linkedProviders: string[], providerId: string): boolean {
  return linkedProviders.includes(providerId) && linkedProviders.length > 1;
}
