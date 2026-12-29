import { afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";
import { readRepository, repositoryName } from "./github-app";

vi.mock("server-only", () => ({}));
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const config = { owner: "5", repoId: 8, appId: 12, pem: pair.privateKey.export({ format: "pem", type: "pkcs8" }).toString() };
const user = { login: repositoryName.split("/")[0], id: 5 };
const permissions = { contents: "read", metadata: "read" };
const app = { id: 9, account: user, app_id: 12, permissions, repository_selection: "selected", suspended_at: null };
const grant = { token: "ephemeral", permissions, expires_at: new Date(Date.now() + 3600000).toISOString() };
const repo = { id: 8, full_name: repositoryName, owner: user, private: true, default_branch: "main" };
const head = "a".repeat(40);
function stub(...responses: unknown[]) {
  const fetcher = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () => Response.json(responses.shift()));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => { vi.unstubAllGlobals(); });
describe("private GitHub App", () => {
  it("signs a short-lived JWT, downscopes to one ID, pins the tree and never downloads code", async () => {
    const fetcher = stub(app, grant, repo, { object: { type: "commit", sha: head } }, { truncated: false, tree: [] });
    expect(await readRepository(config)).toEqual({ tree: [], head, installationId: "9" });
    const calls = fetcher.mock.calls;
    expect(calls.map(([, o]) => o.method)).toEqual(["GET", "POST", "GET", "GET", "GET"]);
    expect(calls.every(([url, o]) => url.startsWith("https://api.github.com/") && o.redirect === "error" && o.cache === "no-store")).toBe(true);
    expect(calls[4][0]).toContain("/git/trees/" + head + "?recursive=1");
    expect(JSON.parse(calls[1][1].body as string)).toEqual({ repository_ids: [8], permissions: { contents: "read" } });
    const [header, claims, sig] = new Headers(calls[0][1].headers).get("authorization")!.slice(7).split(".");
    expect(verify("RSA-SHA256", Buffer.from(header + "." + claims), pair.publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    const { iat, exp, iss } = JSON.parse(Buffer.from(claims, "base64url").toString());
    expect(exp - iat).toBeLessThanOrEqual(600);
    expect(iss).toBe("12");
    expect(new Headers(calls[2][1].headers).get("authorization")).toBe("Bearer ephemeral");
  });
  it("rejects additional grants, wrong accounts, public or substituted repositories and expired tokens", async () => {
    for (const responses of [
      [{ ...app, account: { ...user, id: 22 } }], [{ ...app, app_id: 55 }], [{ ...app, repository_selection: "all" }],
      [{ ...app, permissions: { contents: "write" } }], [app, { ...grant, permissions: { ...permissions, issues: "read" } }],
      [app, { ...grant, expires_at: new Date(0).toISOString() }], [app, grant, { ...repo, private: false }],
      [app, grant, { ...repo, id: 77 }], [app, grant, { ...repo, owner: { ...user, id: 10 } }],
    ]) {
      const count = responses.length;
      const fetcher = stub(...responses);
      await expect(readRepository(config)).rejects.toMatchObject({ status: expect.any(Number) });
      expect(fetcher).toHaveBeenCalledTimes(count);
    }
  });
  it("reports provider failures without echoing private error bodies", async () => {
    for (const [provider, status] of [[403,403],[404,403],[401,403],[429,429],[500,502]]) {
      vi.stubGlobal("fetch", async () => new Response("private details", { status: provider }));
      await expect(readRepository(config)).rejects.toMatchObject({ status, message: expect.not.stringContaining("private details") });
    }
    vi.stubGlobal("fetch", async () => { throw Error("private details"); });
    await expect(readRepository(config)).rejects.toMatchObject({ status: 503, message: expect.not.stringContaining("private details") });
  });
});
