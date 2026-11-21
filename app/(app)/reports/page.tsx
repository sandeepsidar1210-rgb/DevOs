import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { getModule } from "@/config/modules";
import { ReportsView } from "@/features/reports/components/reports-view";
import { getReports } from "@/features/reports/data/get-reports";
import { IS_SAMPLE_DATA } from "@/lib/sample-data";

const appModule = getModule("reports");

export const metadata: Metadata = { title: appModule.title };

export default async function ReportsPage() {
  const data = await getReports();

  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />
      <ReportsView data={data} />
    </div>
  );
}
