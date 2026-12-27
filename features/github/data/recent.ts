import "server-only";
import { getDb } from "@/lib/server/db";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { parseActivity, RECENT, REPO_ACTIVITY } from "../lib/feed";
import { getGitHubLink } from "./queries";
import { GitHubError, getGitHubToken, query } from "./client";

export async function recentGitHub(userId: string, repositoryId?: string) {
  const link = await getGitHubLink(userId);
  if (!link) throw new GitHubError("Connect GitHub first.", 409);
  const repository = repositoryId && await getDb().repository.findFirst({
    where: { id: repositoryId, account: { userId, githubId: link.githubId } }, select: { githubId: true },
  });
  if (repositoryId && !repository) throw new GitHubError("Repository unavailable.", 404);
  const limit = await consumeRateLimit("githubRead", userId);
  if (!limit.allowed) throw new GitHubError(rateLimitedMessage(limit.retryAfter), 429);
  try {
    const token = await getGitHubToken(userId, link.rowId);
    const raw = repository ? await query(token, REPO_ACTIVITY, { id: repository.githubId }) : await query(token, RECENT);
    if ((await getGitHubLink(userId))?.rowId !== link.rowId) throw new GitHubError("Connection changed. Refresh GitHub.", 409);
    return parseActivity(raw, link.githubId, repository ? repository.githubId : undefined);
  } catch (error) {
    if (error instanceof GitHubError) throw error;
    throw new GitHubError("Recent activity is unavailable. Refresh and try again.");
  }
}
