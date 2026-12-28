import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/server/db";
import { getGitHubLink } from "@/features/github/data/queries";
import { GitHubError, getGitHubToken, query } from "@/features/github/data/client";
import { parseFile } from "@/shared/practice";

const fileQuery = `query ($id: ID!) {
  viewer { databaseId login }
  node(id:$id) { ... on Repository {
    id visibility owner { login }
    object(expression:"HEAD:devos/leetcode.json") { ... on Blob { byteSize isBinary isTruncated text } }
  } }
}`;
const document = z.object({
  viewer: z.object({ databaseId: z.int(), login: z.string() }),
  node: z.object({
    id: z.string(),
    visibility: z.literal("PUBLIC"),
    owner: z.object({ login: z.string() }),
    object: z.object({
      byteSize: z.int().max(24000),
      isBinary: z.literal(false),
      isTruncated: z.literal(false),
      text: z.string().max(24000),
    }),
  }),
});

export async function ownedSource(userId: string, id: string) {
  const link = await getGitHubLink(userId);
  if (!link) return null;
  const repo = await getDb().repository.findFirst({
    where: { id, account: { userId, githubId: link.githubId } },
    select: { githubId: true },
  });
  return repo && { link, repo };
}

// A fixed public blob in the user's own snapshot. Never request a supplied URL.
export async function readPersonalFile(userId: string, repositoryId: string) {
  const source = await ownedSource(userId, repositoryId);
  if (!source) throw new GitHubError("Reconnect GitHub, sync your repositories and select the source again.", 409);
  const { link, repo } = source;
  const token = await getGitHubToken(userId, link.rowId);
  const raw = await query(token, fileQuery, { id: repo.githubId });
  const result = document.safeParse(raw);
  if (!result.success)
    throw new GitHubError("Check the public devos/leetcode.json file, default branch and 24 KB limit.", 422);
  const { node, viewer } = result.data;
  if (node.id !== repo.githubId || node.owner.login !== viewer.login || String(viewer.databaseId) !== link.githubId)
    throw new GitHubError("GitHub owner changed. Refresh your connection.", 409);
  try {
    return { file: parseFile(node.object.text), link };
  } catch {
    throw new GitHubError("Invalid submission file. Check version 1 and the example format.", 422);
  }
}
