import { GitHubError } from "@/features/github/data/client";
import { recentGitHub } from "@/features/github/data/recent";
import { authenticated } from "@/lib/server/daily-api";
import { githubRecentQuery } from "@/shared/github";

const headers = { "Cache-Control": "private, no-store" };

export function GET(request: Request) {
  return authenticated(request, async userId => {
    const params = new URL(request.url).searchParams;
    const parsed = githubRecentQuery.safeParse(Object.fromEntries(params));
    if (!parsed.success || params.size > 1)
      return Response.json({ error: { code: "INVALID_QUERY" } }, { status: 400, headers });
    try {
      return Response.json(await recentGitHub(userId, parsed.data.repositoryId), { headers });
    } catch (error) {
      if (!(error instanceof GitHubError)) throw error;
      return Response.json({ error: { code: "GITHUB_ERROR", message: error.userMessage } }, { status: error.status, headers });
    }
  });
}
