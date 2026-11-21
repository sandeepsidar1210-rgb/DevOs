import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { CodingActivityChart } from "@/features/dashboard/components/coding-activity-chart";
import { OverviewStats } from "@/features/dashboard/components/overview-stats";
import { RecentProjects } from "@/features/dashboard/components/recent-projects";
import { TodaysGoals } from "@/features/dashboard/components/todays-goals";
import { WeeklyProgress } from "@/features/dashboard/components/weekly-progress";
import { getDashboardData } from "@/features/dashboard/data/get-dashboard-data";
import { IS_SAMPLE_DATA } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Server Component: fetches data once and hands plain props to widgets.
 * Only the chart and the goals checklist ship JavaScript to the browser.
 */
export default async function DashboardPage() {
  const data = await getDashboardData();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your coding activity, goals and progress at a glance."
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />

      <OverviewStats stats={data.stats} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CodingActivityChart data={data.activity} />
        </div>
        <TodaysGoals initialGoals={data.goals} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentProjects projects={data.projects} referenceDate={data.referenceDate} />
        </div>
        <WeeklyProgress targets={data.weeklyTargets} week={data.activity.slice(-7)} />
      </div>
    </div>
  );
}
