import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BookMarked, Check, Eye, Flame, GitBranch, ShieldCheck, Star, Trophy, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { bestStreak, currentStreak } from "@/features/dashboard/lib/metrics";
import { ContributionHeatmap } from "@/features/github/components/contribution-heatmap";
import { SyncButton } from "@/features/github/components/sync-button";
import { TrendChart } from "@/features/github/components/trend-chart";
import { getGitHubData, getGitHubLink } from "@/features/github/data/queries";
import { isStale, languageShares } from "@/features/github/lib/github";
import { addDays } from "@/lib/dates";
import { formatRelativeDay } from "@/lib/format";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getUserToday } from "@/lib/server/preferences";

const appModule = getModule("github");

export const metadata: Metadata = { title: appModule.title };

export default function GitHubPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <GitHubContent />
      </Suspense>
    </div>
  );
}

async function GitHubContent() {
  const userId = await getCurrentUserId();
  const link = await getGitHubLink(userId);
  if (!link) return <ConnectGitHub />;

  const [data, { today, timeZone }] = await Promise.all([getGitHubData(userId, link.githubId), getUserToday(userId)]);
  const lastSynced = data?.lastSyncedAt ?? null;
  const status = lastSynced
    ? `Synced ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone }).format(lastSynced)}`
    : "Not synced yet";
  const sync = <SyncButton stale={isStale(lastSynced, new Date())} status={status} />;

  if (!data) {
    return (
      <div className="space-y-6">
        {sync}
        <Card className="border-dashed shadow-none">
          <EmptyState icon={GitBranch} title="No GitHub data yet" description="The first sync starts by itself and takes a few seconds." />
        </Card>
      </div>
    );
  }

  const active = new Set(data.days.filter((d) => d.count > 0).map((d) => d.date));
  const pastYear = data.days.filter((d) => d.date > addDays(today, -365)).reduce((sum, d) => sum + d.count, 0);
  const languages = languageShares(data.repositories);
  const stars = data.repositories.reduce((sum, r) => sum + r.stars, 0);
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href={`https://github.com/${encodeURIComponent(data.login)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 text-sm font-medium hover:underline"
        >
          <GitBranch className="size-4 text-muted-foreground" aria-hidden /> {data.login}
        </a>
        {sync}
      </div>

      <section aria-label="GitHub summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Contributions" value={String(pastYear)} change="Past year" icon={Activity} />
        <StatCard label="Current streak" value={days(currentStreak(active, today))} change="Days with contributions" icon={Flame} />
        <StatCard label="Best streak" value={days(bestStreak(active))} change="Since first sync" icon={Trophy} />
        <StatCard label="Public repositories" value={String(data.repositories.length)} change={`${stars} ${stars === 1 ? "star" : "stars"}`} icon={BookMarked} />
      </section>

      <SectionCard title="Contributions" description="The past year on GitHub. These are counts, not coding time.">
        <ContributionHeatmap days={data.days} today={today} />
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Commits and pull requests" description="Per month" className="xl:col-span-2">
          <TrendChart months={data.months.map(({ month, commits, pullRequests }) => ({ month, commits, pullRequests }))} />
        </SectionCard>
        <SectionCard title="Languages" description="Share of code in your public repositories">
          {languages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No code found yet.</p>
          ) : (
            <ul className="space-y-3">
              {languages.map((l) => (
                <li key={l.name}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>{l.name}</span>
                    <span className="font-mono text-muted-foreground tabular-nums">{l.percent}%</span>
                  </div>
                  <ProgressBar value={l.percent} label={`${l.name} share`} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Public repositories" description="Most recently pushed first">
        {data.repositories.length === 0 ? (
          <EmptyState icon={BookMarked} title="No public repositories" className="py-5" />
        ) : (
          <ul className="max-h-[28rem] divide-y overflow-y-auto">
            {data.repositories.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:underline">
                    {r.name}
                  </a>
                  {r.description && <p className="truncate text-xs text-muted-foreground">{r.description}</p>}
                </div>
                {r.isFork && <Badge variant="outline">Fork</Badge>}
                {r.isArchived && <Badge variant="outline">Archived</Badge>}
                {r.primaryLanguage && <span className="hidden text-xs text-muted-foreground sm:inline">{r.primaryLanguage}</span>}
                {r.stars > 0 && (
                  <span className="flex items-center gap-1 font-mono text-xs text-subtle-foreground">
                    <Star className="size-3" aria-label="Stars" /> {r.stars}
                  </span>
                )}
                {r.pushedAt && <span className="w-16 shrink-0 text-right text-xs text-subtle-foreground">{formatRelativeDay(r.pushedAt.toISOString(), today)}</span>}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}

const permissions = [
  {
    title: "What DevOS will read",
    description: "Read-only access",
    icon: Eye,
    mark: <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />,
    items: ["Your public profile (username)", "Public repositories: names, languages and stars", "Contribution counts per day", "Commit and pull request totals"],
  },
  {
    title: "What DevOS will never do",
    description: "Your code stays yours",
    icon: ShieldCheck,
    mark: <X className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />,
    items: ["Write to, delete or fork any repository", "Read source code or private repositories", "Count contributions as coding time"],
  },
];

function ConnectGitHub() {
  return (
    <div className="space-y-6">
      <Card className="border-dashed shadow-none">
        <EmptyState
          icon={GitBranch}
          title="Connect your GitHub account"
          description="See your contributions, streaks, languages and repositories here."
          action={
            <Button asChild>
              <Link href="/settings">
                <GitBranch /> Connect in Settings
              </Link>
            </Button>
          }
        />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {permissions.map(({ title, description, icon: Icon, items, mark }) => (
          <SectionCard key={title} title={title} description={description} action={<Icon className="size-4 text-subtle-foreground" aria-hidden />}>
            <ul className="space-y-2">
              {items.map((text) => (
                <li key={text} className="flex items-start gap-2 text-sm text-muted-foreground">
                  {mark}
                  {text}
                </li>
              ))}
            </ul>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
