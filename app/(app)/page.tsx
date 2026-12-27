import { GitHubOverview } from "@/features/github/components/overview";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { CodingActivity } from "@/features/activity/components/coding-activity";
import { getActivityEntries, getProjectOptions } from "@/features/activity/data/queries";
import { OverviewStats } from "@/features/dashboard/components/overview-stats";
import { RecentProjects } from "@/features/dashboard/components/recent-projects";
import { WeeklyProgress } from "@/features/dashboard/components/weekly-progress";
import { getDashboardData } from "@/features/dashboard/data/get-dashboard-data";
import { GoalPlanner } from "@/features/goals/components/goal-planner";
import { getGoalPlan } from "@/features/goals/data/queries";
import { resolvePlannerDay } from "@/features/goals/lib/goals";
import { addDays, todayKey } from "@/lib/dates";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getPreferences } from "@/lib/server/preferences";

export const metadata: Metadata = { title: "Dashboard" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Static header + request-time content. Everything inside <Suspense> is
 * computed from the current user's rows on every request. `?day=YYYY-MM-DD`
 * picks the day the goal planner shows (default: today in the user's zone).
 */
export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Your coding activity, goals and progress at a glance." />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  const userId = await getCurrentUserId();
  const [preferences, params] = await Promise.all([getPreferences(userId), searchParams]);
  const today = todayKey(preferences.timeZone);
  const day = resolvePlannerDay(params.day, today);
  const [data, plan, entries, projectOptions] = await Promise.all([
    getDashboardData(userId, preferences, today),
    getGoalPlan(userId, day),
    // The chart's 14-day window; older entries are logged but not listed (05c-plan, decision 5).
    getActivityEntries(userId, addDays(today, -13), today),
    getProjectOptions(userId),
  ]);

  return (
    <div className="space-y-6">
      <OverviewStats stats={data.stats} />
      <GitHubOverview userId={userId} today={today}/>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CodingActivity days={data.activity} entries={entries} projects={projectOptions} today={today} />
        </div>
        <GoalPlanner date={plan.date} today={today} goals={plan.goals} carryOverCount={plan.carryOverCount} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentProjects projects={data.projects} today={data.today} timeZone={data.timeZone} />
        </div>
        <WeeklyProgress targets={data.weeklyTargets} week={data.activity.slice(-7)} />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[106px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-[352px] rounded-xl xl:col-span-2" />
        <Skeleton className="h-[352px] rounded-xl" />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
