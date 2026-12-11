import { Suspense } from "react";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { getModule } from "@/config/modules";
import { getActivityEntries, getProjectOptions } from "@/features/activity/data/queries";
import { ReportsView } from "@/features/reports/components/reports-view";
import { TimeHistory } from "@/features/reports/components/time-history";
import { getReports } from "@/features/reports/data/get-reports";
import { addMonths, resolveMonth } from "@/features/reports/lib/aggregate";
import { addDays } from "@/lib/dates";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getUserToday } from "@/lib/server/preferences";

const appModule = getModule("reports");

export const metadata: Metadata = { title: appModule.title };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `?month=YYYY-MM` picks the month the time history shows. */
export default function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={
          <Button asChild variant="outline" size="sm">
            <a href="/reports/export" download>
              <Download /> Export CSV
            </a>
          </Button>
        }
      />
      <Suspense fallback={<ReportsSkeleton />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReportsContent({ searchParams }: { searchParams: SearchParams }) {
  const userId = await getCurrentUserId();
  const [{ today }, params] = await Promise.all([getUserToday(userId), searchParams]);
  const month = resolveMonth(params.month, today);
  const [data, entries, projects] = await Promise.all([
    getReports(userId),
    getActivityEntries(userId, month, addDays(addMonths(month, 1), -1)),
    getProjectOptions(userId),
  ]);

  return (
    <div className="space-y-6">
      <ReportsView data={data} />
      <TimeHistory month={month} today={today} entries={entries} projects={projects} />
    </div>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading reports">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[106px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
