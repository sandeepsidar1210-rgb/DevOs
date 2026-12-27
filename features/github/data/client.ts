import "server-only";
import { getAuth } from "@/lib/server/auth";
import { MAX_REPO_PAGES, parseProfile, parseRepositories, profileQuery, REPOSITORIES_QUERY, type SyncedRepository } from "../lib/github";

/** Read-only GitHub GraphQL client. The token never leaves the server and is never logged. */

export class GitHubError extends Error {
  constructor(readonly userMessage: string, readonly status = 502) {
    super(userMessage);
  }
}

/** Decrypts the user's own GitHub token (Better Auth stores it encrypted). */
export async function getGitHubToken(userId: string, accountRowId: string): Promise<string> {
  try {
    const { accessToken } = await getAuth().api.getAccessToken({ body: { accountId: accountRowId, userId } });
    if (accessToken) return accessToken;
  } catch {
    // Provider error bodies may contain credentials. Never forward them.
  }
  throw new GitHubError("GitHub authorization is unavailable. Disconnect and reconnect GitHub in Account settings.", 403);
}

export async function query(token: string, text: string, variables: Record<string, unknown> = {}): Promise<unknown> {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "DevOS" },
    body: JSON.stringify({ query: text, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (response.status === 401) throw new GitHubError("GitHub no longer accepts this connection. Disconnect and reconnect GitHub in Settings.", 403);
  if (response.status === 403 || response.status === 429) throw new GitHubError("GitHub's rate limit was reached. Try again later.", 429);
  if (!response.ok) throw new GitHubError("GitHub isn't responding right now. Try again later.");
  const body = (await response.json()) as { data?: unknown; errors?: { type?: string }[] };
  if (body.errors?.some((e) => e.type === "RATE_LIMITED")) throw new GitHubError("GitHub's rate limit was reached. Try again later.", 429);
  // Partial data is refused: saving it could wipe good data.
  if (body.errors?.length || !body.data) throw new GitHubError("GitHub returned an error. Try again later.");
  return body.data;
}

export async function fetchGitHubData(token: string, now: Date) {
  const profile = parseProfile(await query(token, profileQuery(now)), now);
  const repositories: SyncedRepository[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_REPO_PAGES; page++) {
    const result = parseRepositories(await query(token, REPOSITORIES_QUERY, { after }));
    repositories.push(...result.repositories);
    after = result.next;
    if (!after) break;
  }
  if (after) throw new GitHubError("More than 500 repositories. Your previous sync is preserved.");
  return { ...profile, repositories };
}
