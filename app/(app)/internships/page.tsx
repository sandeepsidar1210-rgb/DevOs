import { Suspense } from "react";
import type { Metadata } from "next";
import { Award, MessagesSquare, Reply, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { PipelineBoard } from "@/features/internships/components/pipeline-board";
import { PrepChecklist } from "@/features/internships/components/prep-checklist";
import { getApplications, getPrepItems } from "@/features/internships/data/get-internship-data";
import { responseRate, submitted } from "@/features/internships/lib/pipeline";
import { getCurrentUserId } from "@/lib/server/current-user";

const appModule = getModule("internships");

export const metadata: Metadata = { title: appModule.title };

export default function InternshipsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={
          <SampleDataBadge
            label="Demo data"
            description="Seeded demo records in your database (company names are fictional). Managing your own applications arrives in Milestone 6."
          />
        }
      />
      <Suspense fallback={<InternshipsSkeleton />}>
        <InternshipsContent />
      </Suspense>
    </div>
  );
}

async function InternshipsContent() {
  const userId = await getCurrentUserId();
  const [applications, prepItems] = await Promise.all([getApplications(userId), getPrepItems(userId)]);
  const sent = submitted(applications);
  const rejected = applications.filter((a) => a.stage === "Rejected").length;

  return (
    <div className="space-y-6">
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

function InternshipsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading internship prep">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[106px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
