import Link from "next/link";
import { GitBranch } from "lucide-react";
import { getDb } from "@/lib/server/db";
import { addDays, fromDateKey } from "@/lib/dates";
import { getGitHubLink } from "../data/queries";

export async function GitHubOverview({ userId, today }: { userId: string; today: string }) {
  const link = await getGitHubLink(userId);
  if (!link) return null;
  const account = await getDb().gitHubAccount.findFirst({
    where: { userId, githubId: link.githubId },
    select: { login: true, _count: { select: { repositories: true } },
      contributions: { where: { date: { gte: fromDateKey(addDays(today, -6)), lte: fromDateKey(today) } }, select: { count: true } } },
  });
  if (!account) return null;
  const weekly = account.contributions.reduce((sum, day) => sum + day.count, 0);
  return <Link href="/github" className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm hover:border-primary">
    <GitBranch className="size-4" aria-hidden/>
    <span className="font-medium">GitHub · @{account.login}</span>
    <span className="text-muted-foreground">{weekly} contributions in 7 days · {account._count.repositories} public repositories</span>
    <span className="ml-auto">View activity →</span>
  </Link>;
}
