import type { Metadata } from "next";
import { Award, MessagesSquare, Reply, Send } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { PipelineBoard } from "@/features/internships/components/pipeline-board";
import { PrepChecklist } from "@/features/internships/components/prep-checklist";
import { getApplications, getPrepItems } from "@/features/internships/data/get-internship-data";
import { responseRate, submitted } from "@/features/internships/lib/pipeline";
import { IS_SAMPLE_DATA } from "@/lib/sample-data";

const appModule = getModule("internships");

export const metadata: Metadata = { title: appModule.title };

export default async function InternshipsPage() {
  const [applications, prepItems] = await Promise.all([getApplications(), getPrepItems()]);
  const sent = submitted(applications);
  const rejected = applications.filter((a) => a.stage === "Rejected").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />

      <section aria-label="Applications summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Applications sent" value={String(sent.length)} change={`${rejected} closed`} icon={Send} />
        <StatCard label="Response rate" value={`${responseRate(applications)}%`} change="Beyond 'Applied'" icon={Reply} />
        <StatCard
          label="Interviews"
          value={String(applications.filter((a) => a.stage === "Interview").length)}
          change="In progress"
          icon={MessagesSquare}
        />
        <StatCard
          label="Offers"
          value={String(applications.filter((a) => a.stage === "Offer").length)}
          trend="up"
          change="Awaiting your reply"
          icon={Award}
        />
      </section>

      <section aria-labelledby="pipeline-heading" className="space-y-3">
        <h2 id="pipeline-heading" className="text-sm font-medium">
          Pipeline
        </h2>
        <PipelineBoard applications={applications} />
      </section>

      <PrepChecklist items={prepItems} />
    </div>
  );
}
