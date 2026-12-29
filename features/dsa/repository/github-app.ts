import "server-only";
import { sign } from "node:crypto";
import { z } from "zod";
import { gitTree } from "./scan";

const login = "sandeepsidar1210-rgb";
export const repositoryName = login + "/DSA_practice";
const base = "/repos/" + repositoryName;
const id = z.int().positive();
const identity = z.object({ id, login: z.literal(login) });
const permissions = z.strictObject({ contents: z.literal("read"), metadata: z.literal("read").optional() });
const install = z.object({
  id, app_id: id, account: identity, permissions,
  repository_selection: z.literal("selected"), suspended_at: z.null(),
});
const grant = z.object({
  token: z.string().min(1), expires_at: z.iso.datetime({ offset: true }), permissions,
});
const repository = z.object({
  id, private: z.literal(true), full_name: z.literal(repositoryName), owner: identity, default_branch: z.literal("main"),
});
const ref = z.object({ object: z.object({ type: z.literal("commit"), sha: z.string().regex(/^[0-9a-f]{40}$/) }) });

export class RepositoryError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function repositoryConfig(owner: string) {
  const { DSA_GITHUB_OWNER_ID, DSA_GITHUB_APP_ID, DSA_GITHUB_PRIVATE_KEY, DSA_GITHUB_REPOSITORY_ID } = process.env;
  const appId = Number(DSA_GITHUB_APP_ID);
  const repoId = Number(DSA_GITHUB_REPOSITORY_ID);
  if (!DSA_GITHUB_PRIVATE_KEY || owner !== DSA_GITHUB_OWNER_ID || !/^\d+$/.test(owner) ||
      !id.safeParse(appId).success || !id.safeParse(repoId).success) return null;
  return { owner, appId, repoId, pem: DSA_GITHUB_PRIVATE_KEY.replace(/\\n/g, "\n") };
}
type Config = NonNullable<ReturnType<typeof repositoryConfig>>;

function jwt(config: Config) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = encode({ alg: "RS256", typ: "JWT" }) + "." +
    encode({ iss: String(config.appId), iat: now - 60, exp: now + 480 });
  try {
    return payload + "." + sign("RSA-SHA256", Buffer.from(payload), config.pem).toString("base64url");
  } catch {
    throw new RepositoryError(503, "Check the GitHub App signing key on the server.");
  }
}

const denied = () => new RepositoryError(403, "Check the GitHub App installation, selected repository and read-only permissions.");

async function github<T>(schema: z.ZodType<T>, path: string, bearer: string, body?: object): Promise<T> {
  try {
    const response = await fetch("https://api.github.com" + path, {
      method: body ? "POST" : "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: "Bearer " + bearer, Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10", "User-Agent": "DevOS-DSA", "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0")
      throw new RepositoryError(429, "GitHub is rate limiting refreshes. Try again later.");
    if ([401, 403, 404].includes(response.status)) throw denied();
    if (!response.ok) throw new RepositoryError(502, "GitHub could not complete the scan. Try again.");
    const parsed = schema.safeParse(await response.json());
    if (!parsed.success) throw new RepositoryError(502, "Unexpected or incomplete GitHub response. Check App permissions and retry.");
    return parsed.data;
  } catch (err) {
    // Never propagate provider response bodies, JWTs, headers or key errors.
    if (err instanceof RepositoryError) throw err;
    throw new RepositoryError(503, "Unable to reach GitHub. Check the connection and retry.");
  }
}

// Only the installation token exchange uses POST. No OAuth token, file body,
// user-supplied URL, redirect or stored installation credential is involved.
export async function readRepository(config: Config, previous?: string) {
  const signed = jwt(config);
  const app = await github(install, base + "/installation", signed);
  if (app.app_id !== config.appId || String(app.account.id) !== config.owner) throw denied();
  const access = await github(grant, "/app/installations/" + app.id + "/access_tokens", signed, {
    repository_ids: [config.repoId], permissions: { contents: "read" },
  });
  if (Date.parse(access.expires_at) <= Date.now()) throw denied();
  const repo = await github(repository, base, access.token);
  if (repo.id !== config.repoId || String(repo.owner.id) !== config.owner) throw denied();
  const head = (await github(ref, base + "/git/ref/heads/main", access.token)).object.sha;
  const tree = head === previous ? null :
    (await github(gitTree, base + "/git/trees/" + head + "?recursive=1", access.token)).tree;
  return { tree, head, installationId: String(app.id) };
}
