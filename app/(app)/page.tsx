import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { CodingActivityChart } from "@/features/dashboard/components/coding-activity-chart";
import { OverviewStats } from "@/features/dashboard/components/overview-stats";
import { RecentProjects } from "@/features/dashboard/components/recent-projects";
import { TodaysGoals } from "@/features/dashboard/components/todays-goals";
import { WeeklyProgress } from "@/features/dashboard/components/weekly-progress";
import { getDashboardData } from "@/features/dashboard/data/get-dashboard-data";
import { getCurrentUserId } from "@/lib/server/current-user";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Static header + request-time content. Everything inside <Suspense> is
 * computed from the current user's rows on every request.
 */
export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your coding activity, goals and progress at a glance."
        actions={
          <SampleDataBadge
            label="Demo activity"
            description="Coding activity and today's goals are seeded demo records in your database. Logging your own arrives in Milestone 5. Projects and DSA numbers are live."
          />
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

async function DashboardContent() {
  const userId = await getCurrentUserId();
  const data = await getDashboardData(userId);

  return (
    <div className="space-y-6">
      <OverviewStats stats={data.stats} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CodingActivityChart data={data.activity} />
        </div>
        <TodaysGoals goals={data.goals} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentProjects projects={data.projects} today={data.today} />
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
