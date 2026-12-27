/**
 * Integration tests for GitHub account linking.
 *
 * Runs a REAL Better Auth instance (in-memory database) with the SAME
 * account-security options the app uses (`accountSecurityOptions`) and
 * Better Auth's real GitHub provider. Only GitHub's HTTP API is faked, by
 * intercepting `fetch` for github.com / api.github.com, so each test
 * controls what GitHub reports (user id, email, verified flag).
 *
 * Every request goes through `auth.handler`, exactly like the app's
 * /api/auth/[...all] route, including cookies and the OAuth `state` check.
 */
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountSecurityOptions } from "./security-options";

const BASE = "http://localhost:3000";
const PASSWORD = "Test-Password-123";

// ── Fake GitHub ──────────────────────────────────────────────────────────

interface FakeGitHub {
  id: number;
  login: string;
  emails: { email: string; primary: boolean; verified: boolean }[];
}

let github: FakeGitHub;

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

function fakeGitHubFetch(input: RequestInfo | URL): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://github.com/login/oauth/access_token")) {
    return Promise.resolve(json({ access_token: "gho_plaintext_test_token", token_type: "bearer", scope: "read:user,user:email" }));
  }
  if (url === "https://api.github.com/user") {
    // Like many real accounts, the public profile email is hidden (null);
    // Better Auth then takes the primary email from /user/emails.
    return Promise.resolve(json({ id: github.id, login: github.login, name: github.login, email: null, avatar_url: null }));
  }
  if (url === "https://api.github.com/user/emails") return Promise.resolve(json(github.emails));
  return Promise.reject(new Error(`Unexpected network request in test: ${url}`));
}

// ── Test app + "browser" helpers ─────────────────────────────────────────

type MemoryDb = Record<"user" | "session" | "account" | "verification", Record<string, unknown>[]>;

import { mobileAuth } from "./mobile";

function createTestAuth() {
  const db: MemoryDb = { user: [], session: [], account: [], verification: [] };
  const auth = betterAuth({
    ...mobileAuth,
    baseURL: BASE,
    secret: "integration-test-secret-0123456789abcdef",
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true },
    socialProviders: { github: { clientId: "test-client-id", clientSecret: "test-client-secret" } },
    // The production settings under test.
    account: {
      ...accountSecurityOptions,
      accountLinking: { ...accountSecurityOptions.accountLinking, trustedProviders: [...accountSecurityOptions.accountLinking.trustedProviders] },
    },
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
  return { auth, db };
}

/** A minimal cookie jar: one per simulated browser. */
class Browser {
  private cookies = new Map<string, string>();

  constructor(private auth: ReturnType<typeof createTestAuth>["auth"]) {}

  private store(res: Response) {
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (value === "" || /max-age=0/i.test(raw)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  private cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  async request(method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
    const headers = new Headers({ origin: BASE, cookie: this.cookieHeader() });
    if (body !== undefined) headers.set("content-type", "application/json");
    const res = await this.auth.handler(new Request(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    this.store(res);
    return res;
  }

  async signUp(email: string) {
    const res = await this.request("POST", "/api/auth/sign-up/email", { email, password: PASSWORD, name: email.split("@")[0] });
    expect(res.status).toBe(200);
  }

  async signInWithPassword(email: string) {
    return this.request("POST", "/api/auth/sign-in/email", { email, password: PASSWORD });
  }

  /** Follows Better Auth's redirect to "GitHub" and back to our callback; returns the final redirect URL. */
  private async completeOAuth(startUrl: string): Promise<URL> {
    const state = new URL(startUrl).searchParams.get("state");
    expect(state).toBeTruthy();
    const res = await this.request("GET", `/api/auth/callback/github?code=fake-code&state=${encodeURIComponent(state!)}`);
    expect([301, 302, 303, 307]).toContain(res.status);
    return new URL(res.headers.get("location")!, BASE);
  }

  /** Settings → "Connect GitHub" (explicit linking; must be signed in). */
  async linkGitHub(): Promise<URL> {
    const res = await this.request("POST", "/api/auth/link-social", {
      provider: "github",
      callbackURL: "/settings?linked=github",
      errorCallbackURL: "/settings",
    });
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    return this.completeOAuth(url);
  }

  /** Sign-in page → "Continue with GitHub". */
  async signInWithGitHub(): Promise<URL> {
    const res = await this.request("POST", "/api/auth/sign-in/social", { provider: "github", callbackURL: "/", errorCallbackURL: "/sign-in" });
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    return this.completeOAuth(url);
  }

  async sessionUserId(): Promise<string | null> {
    const session = await this.auth.api.getSession({ headers: new Headers({ cookie: this.cookieHeader() }) });
    return session?.user.id ?? null;
  }
}

// ── Helpers over the in-memory tables ────────────────────────────────────

const userByEmail = (db: MemoryDb, email: string) => db.user.find((u) => u.email === email) as { id: string } | undefined;
const accountsOf = (db: MemoryDb, userId: string) => db.account.filter((a) => a.userId === userId) as { id: string; providerId: string; accessToken?: string }[];
const githubAccounts = (db: MemoryDb) => db.account.filter((a) => a.providerId === "github") as { id: string; userId: string; accountId: string; accessToken?: string }[];

// ── Tests ────────────────────────────────────────────────────────────────

describe("GitHub account linking (real Better Auth, fake GitHub)", () => {
  let auth: ReturnType<typeof createTestAuth>["auth"];
  let db: MemoryDb;

  beforeEach(() => {
    ({ auth, db } = createTestAuth());
    github = { id: 1001, login: "octo-dev", emails: [{ email: "alice@devos.test", primary: true, verified: true }] };
    vi.stubGlobal("fetch", vi.fn(fakeGitHubFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("links GitHub to the signed-in user when GitHub's email is verified and matches", async () => {
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");
    const alice = userByEmail(db, "alice@devos.test")!;

    const landing = await browser.linkGitHub();

    expect(landing.pathname).toBe("/settings");
    expect(landing.searchParams.get("linked")).toBe("github");
    expect(landing.searchParams.get("error")).toBeNull();
    // Same user, no duplicate, both methods attached to the ORIGINAL id.
    expect(db.user).toHaveLength(1);
    expect(userByEmail(db, "alice@devos.test")!.id).toBe(alice.id);
    expect(accountsOf(db, alice.id).map((a) => a.providerId).sort()).toEqual(["credential", "github"]);
    expect(githubAccounts(db)[0].accountId).toBe("1001");
  });

  it("links an Expo session through the browser proxy while keeping provider tokens server-only", async () => {
    const phone = new Browser(auth);
    await phone.signUp("alice@devos.test");
    const callbackURL = "com.devos.mobile:///github";
    const start = await phone.request("POST", "/api/auth/link-social", {
      provider: "github", callbackURL, errorCallbackURL: callbackURL,
    });
    expect(start.status).toBe(200);
    const authUrl = new URL((await start.json()).url);
    expect(authUrl.searchParams.get("scope")?.split(/[ ,]+/).sort()).toEqual(["read:user", "user:email"]);
    const browser = new Browser(auth);
    const proxy = await browser.request("GET", "/api/auth/expo-authorization-proxy?authorizationURL=" + encodeURIComponent(authUrl.href));
    expect(proxy.status).toBe(302);
    const landing = await browser.request("GET", "/api/auth/callback/github?code=fake-code&state=" + encodeURIComponent(authUrl.searchParams.get("state")!));
    expect(landing.headers.get("location")).toContain(callbackURL);
    expect(landing.headers.get("location")).not.toContain("gho_plaintext");
    const account = githubAccounts(db)[0];
    expect(account.userId).toBe(await phone.sessionUserId());
    for (const path of ["get-access-token", "refresh-token"]) {
      const result = await phone.request("POST", "/api/auth/" + path, { accountId: account.id });
      expect(result.status).toBe(404);
    }
    const server = await auth.api.getAccessToken({ body: { accountId: account.id, userId: account.userId } });
    expect(Boolean(server.accessToken)).toBe(true);
    expect((await phone.request("POST", "/api/auth/unlink-account", { accountId: account.id })).ok).toBe(true);
    expect(githubAccounts(db)).toHaveLength(0);
  });

  it("stores the GitHub access token encrypted, never in plain text", async () => {
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");
    await browser.linkGitHub();

    const stored = githubAccounts(db)[0].accessToken;
    expect(stored).toBeTruthy();
    expect(stored).not.toContain("gho_plaintext_test_token");
  });

  it("after linking, both GitHub and password sign-in reach the same user", async () => {
    const owner = new Browser(auth);
    await owner.signUp("alice@devos.test");
    const aliceId = userByEmail(db, "alice@devos.test")!.id;
    await owner.linkGitHub();

    const viaGitHub = new Browser(auth); // a fresh, signed-out browser
    const landing = await viaGitHub.signInWithGitHub();
    expect(landing.searchParams.get("error")).toBeNull();
    expect(await viaGitHub.sessionUserId()).toBe(aliceId);

    const viaPassword = new Browser(auth);
    expect((await viaPassword.signInWithPassword("alice@devos.test")).status).toBe(200);
    expect(await viaPassword.sessionUserId()).toBe(aliceId);

    expect(db.user).toHaveLength(1);
  });

  it("refuses to link when GitHub reports the email as unverified", async () => {
    github.emails = [{ email: "alice@devos.test", primary: true, verified: false }];
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");

    const landing = await browser.linkGitHub();

    expect(landing.pathname).toBe("/settings");
    expect(landing.searchParams.get("error")).toBe("unable_to_link_account");
    expect(githubAccounts(db)).toHaveLength(0);
  });

  it("refuses to link when the GitHub email differs from the account email", async () => {
    github.emails = [{ email: "someone-else@devos.test", primary: true, verified: true }];
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");

    const landing = await browser.linkGitHub();

    expect(landing.searchParams.get("error")).toBe("email_does_not_match");
    expect(githubAccounts(db)).toHaveLength(0);
  });

  it("never links automatically from the sign-in page, even with a verified matching email", async () => {
    const owner = new Browser(auth);
    await owner.signUp("alice@devos.test");

    const stranger = new Browser(auth); // signed out
    const landing = await stranger.signInWithGitHub();

    expect(landing.pathname).toBe("/sign-in");
    expect(landing.searchParams.get("error")).toBe("account_not_linked");
    expect(await stranger.sessionUserId()).toBeNull();
    expect(db.user).toHaveLength(1); // no duplicate user created
    expect(githubAccounts(db)).toHaveLength(0);
  });

  it("refuses to link a GitHub identity that already belongs to another user", async () => {
    // Bob links GitHub id 1001 first.
    github.emails = [{ email: "bob@devos.test", primary: true, verified: true }];
    const bob = new Browser(auth);
    await bob.signUp("bob@devos.test");
    expect((await bob.linkGitHub()).searchParams.get("error")).toBeNull();

    // The same GitHub identity (id 1001) now reports Alice's email.
    github.emails = [{ email: "alice@devos.test", primary: true, verified: true }];
    const alice = new Browser(auth);
    await alice.signUp("alice@devos.test");
    const landing = await alice.linkGitHub();

    expect(landing.searchParams.get("error")).toBe("account_already_linked_to_different_user");
    const links = githubAccounts(db);
    expect(links).toHaveLength(1);
    expect(links[0].userId).toBe(userByEmail(db, "bob@devos.test")!.id);
  });

  it("refuses to remove a user's last sign-in method", async () => {
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");
    const aliceId = userByEmail(db, "alice@devos.test")!.id;
    const [credential] = accountsOf(db, aliceId);

    const res = await browser.request("POST", "/api/auth/unlink-account", { accountId: credential.id });

    expect(res.status).toBe(400);
    expect(accountsOf(db, aliceId)).toHaveLength(1);
  });

  it("allows disconnecting GitHub when a password remains, without touching the user", async () => {
    const browser = new Browser(auth);
    await browser.signUp("alice@devos.test");
    const aliceId = userByEmail(db, "alice@devos.test")!.id;
    await browser.linkGitHub();
    const githubAccount = accountsOf(db, aliceId).find((a) => a.providerId === "github")!;

    const res = await browser.request("POST", "/api/auth/unlink-account", { accountId: githubAccount.id });

    expect(res.status).toBe(200);
    expect(accountsOf(db, aliceId).map((a) => a.providerId)).toEqual(["credential"]);
    expect(userByEmail(db, "alice@devos.test")!.id).toBe(aliceId);
  });

  it("refuses link requests from signed-out browsers", async () => {
    const stranger = new Browser(auth);
    const res = await stranger.request("POST", "/api/auth/link-social", { provider: "github", callbackURL: "/settings" });
    expect(res.status).toBe(401);
    expect(githubAccounts(db)).toHaveLength(0);
  });
});
