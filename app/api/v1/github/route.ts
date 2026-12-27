import { githubDashboard } from "@/features/github/data/dashboard";
import { forgetGitHub, syncGitHub } from "@/features/github/service";
import { readDaily, writeDaily } from "@/lib/server/daily-api";
import { githubChange } from "@/shared/github";

export function GET(request: Request) {
  return readDaily(request, githubDashboard);
}

export function POST(request: Request) {
  return writeDaily(request, githubChange, (userId, change) =>
    change.op === "sync" ? syncGitHub(userId) : forgetGitHub(userId));
}
