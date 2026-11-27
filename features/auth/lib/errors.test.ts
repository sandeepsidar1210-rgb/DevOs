import { describe, expect, it } from "vitest";
import { authErrorMessage, linkResultMessage, oauthErrorMessage } from "./errors";

describe("authErrorMessage", () => {
  it("never reveals whether an email exists on failed sign-in", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 })).toBe("Invalid email or password.");
  });
  it("explains rate limiting", () => {
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many attempts/);
  });
  it("passes through the allowlist message (403)", () => {
    expect(authErrorMessage({ status: 403, message: "Sign-up is restricted." })).toBe("Sign-up is restricted.");
  });
  it("has a fallback", () => {
    expect(authErrorMessage(null)).toMatch(/Something went wrong/);
    expect(authErrorMessage({ status: 500 })).toMatch(/Something went wrong/);
  });
});

describe("oauthErrorMessage", () => {
  it("maps known codes and bounds unknown ones", () => {
    expect(oauthErrorMessage(null)).toBeNull();
    expect(oauthErrorMessage("account_not_linked")).toMatch(/already exists.*connect GitHub in Settings/);
    expect(oauthErrorMessage("unable_to_create_user")).toMatch(/allowlist/);
    expect(oauthErrorMessage("x".repeat(500))!.length).toBeLessThan(120);
  });
});

describe("linkResultMessage", () => {
  const none = { linked: null, error: null, githubLinked: false };

  it("reports success only when the database confirms the link", () => {
    expect(linkResultMessage({ ...none, linked: "github", githubLinked: true })?.kind).toBe("success");
    // A hand-typed ?linked=github without a real link shows nothing.
    expect(linkResultMessage({ ...none, linked: "github", githubLinked: false })).toBeNull();
  });

  it.each([
    ["email_does_not_match", /doesn't match/],
    ["unable_to_link_account", /verified/],
    ["email_not_verified", /verify your primary email/],
    ["account_already_linked_to_different_user", /different DevOS account/],
    ["access_denied", /cancelled/],
  ])("explains %s", (code, pattern) => {
    const result = linkResultMessage({ ...none, error: code });
    expect(result?.kind).toBe("error");
    expect(result?.text).toMatch(pattern);
  });

  it("errors win over a success flag and unknown codes are bounded", () => {
    expect(linkResultMessage({ linked: "github", error: "email_does_not_match", githubLinked: true })?.kind).toBe("error");
    expect(linkResultMessage({ ...none, error: "z".repeat(500) })!.text.length).toBeLessThan(140);
  });
});
