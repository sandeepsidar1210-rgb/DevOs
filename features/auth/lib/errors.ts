/**
 * Turn Better Auth error responses into friendly messages. Messages never
 * reveal whether an email exists ("Invalid email or password"), so the
 * sign-in form can't be used to discover who has an account.
 */

interface AuthErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  if (error.status === 429) return "Too many attempts. Wait a few seconds and try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Invalid email or password.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Sign in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Password is too short.";
    case "PASSWORD_TOO_LONG":
      return "Password is too long.";
    case "INVALID_EMAIL":
      return "Enter a valid email address.";
  }
  if (error.status === 403) return error.message || "This action isn't allowed.";
  return error.message || "Something went wrong. Please try again.";
}

/**
 * Message for the Settings page after returning from GitHub's link flow.
 * Codes are Better Auth's OAUTH_CALLBACK_ERROR_CODES (better-auth/dist/oauth2/errors.mjs).
 * Success is only reported when the database confirms the link (`githubLinked`),
 * so a hand-typed `?linked=github` can't fake it.
 */
export function linkResultMessage(input: {
  linked: string | null;
  error: string | null;
  githubLinked: boolean;
}): { kind: "success" | "error"; text: string } | null {
  if (input.error) {
    switch (input.error) {
      case "email_does_not_match":
        return { kind: "error", text: "GitHub wasn't connected: your GitHub primary email doesn't match this account's email." };
      case "unable_to_link_account":
        return {
          kind: "error",
          text: "GitHub wasn't connected: GitHub didn't confirm your email as verified (verify it on GitHub, then try again), or your session expired.",
        };
      case "email_not_verified":
        return { kind: "error", text: "GitHub wasn't connected: verify your primary email on GitHub first." };
      case "account_already_linked_to_different_user":
        return { kind: "error", text: "GitHub wasn't connected: that GitHub account is already linked to a different DevOS account." };
      case "email_not_found":
        return { kind: "error", text: "GitHub wasn't connected: GitHub didn't share an email address." };
      case "access_denied":
        return { kind: "error", text: "GitHub connection was cancelled." };
      default:
        return { kind: "error", text: `GitHub wasn't connected (${input.error.slice(0, 60)}). Please try again.` };
    }
  }
  if (input.linked === "github" && input.githubLinked) {
    return { kind: "success", text: "GitHub connected. You can now sign in with GitHub or with your email and password." };
  }
  return null;
}

/** Error codes Better Auth puts in the URL after a failed GitHub sign-in. */
export function oauthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "account_not_linked":
      return "A DevOS account with this email already exists, but GitHub isn't connected to it yet. Sign in with your email and password, then connect GitHub in Settings.";
    case "unable_to_create_user":
    case "signup_disabled":
      return "GitHub sign-in was refused: this email isn't on the DevOS allowlist.";
    case "access_denied":
      return "GitHub sign-in was cancelled.";
    default:
      return `GitHub sign-in failed (${code.slice(0, 60)}). Please try again.`;
  }
}
