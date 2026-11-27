import { describe, expect, it } from "vitest";
import { accountSecurityOptions, canUnlink } from "./security-options";

/**
 * Guard rails: these fail if anyone weakens the account-linking setup.
 * Each line maps to a requirement in docs/milestones/04-authentication.md.
 */
describe("accountSecurityOptions", () => {
  const linking = accountSecurityOptions.accountLinking;

  it("links only explicitly (no automatic linking by email at sign-in)", () => {
    expect(linking.enabled).toBe(true);
    expect(linking.disableImplicitLinking).toBe(true);
  });

  it("trusts no provider, so a provider's email must always be verified", () => {
    expect(linking.trustedProviders).toEqual([]);
    expect(linking.trustedProviders).not.toContain("github");
  });

  it("requires the provider email to match the account email", () => {
    expect(linking.allowDifferentEmails).toBe(false);
  });

  it("never lets a user remove their last sign-in method", () => {
    expect(linking.allowUnlinkingAll).toBe(false);
  });

  it("doesn't overwrite the user's profile on link", () => {
    expect(linking.updateUserInfoOnLink).toBe(false);
  });

  it("encrypts stored OAuth tokens", () => {
    expect(accountSecurityOptions.encryptOAuthTokens).toBe(true);
  });
});

describe("canUnlink", () => {
  it("allows disconnecting GitHub when a password also exists", () => {
    expect(canUnlink(["credential", "github"], "github")).toBe(true);
  });
  it("refuses to remove the only sign-in method", () => {
    expect(canUnlink(["github"], "github")).toBe(false);
    expect(canUnlink(["credential"], "credential")).toBe(false);
  });
  it("refuses providers that aren't linked", () => {
    expect(canUnlink(["credential"], "github")).toBe(false);
  });
});
