import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BookMarked, Check, Eye, Flame, GitBranch, ShieldCheck, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { Explorer, RecentWork } from "@/features/github/components/explorer";
import { presentGitHub } from "@/features/github/data/dashboard";
import { ContributionHeatmap } from "@/features/github/components/contribution-heatmap";
import { SyncButton } from "@/features/github/components/sync-button";
import { TrendChart } from "@/features/github/components/trend-chart";
import { getGitHubData, getGitHubLink } from "@/features/github/data/queries";
import { isStale } from "@/features/github/lib/github";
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

  const { year: pastYear, languages, stars, streak, best, repositories } = presentGitHub(data, today);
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
        <StatCard label="Current streak" value={days(streak)} change="Days with contributions" icon={Flame} />
        <StatCard label="Best streak" value={days(best)} change="Since first sync" icon={Trophy} />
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
          <Explorer repos={repositories} timeZone={timeZone} key={status}/>
        )}
      </SectionCard>
      <SectionCard title="Recent GitHub activity" description="Your public pull requests and issues, plus default branch commits from recently pushed repositories.">
        <RecentWork key={lastSynced?.toISOString()} timeZone={timeZone}/>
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
