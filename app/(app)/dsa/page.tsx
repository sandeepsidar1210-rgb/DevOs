import type { Metadata } from "next";
import { CheckCircle2, Clock, RotateCcw, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { SampleDataBadge } from "@/components/shared/sample-data-badge";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { DifficultySplit } from "@/features/dsa/components/difficulty-split";
import { ProblemLog } from "@/features/dsa/components/problem-log";
import { TopicCoverage } from "@/features/dsa/components/topic-coverage";
import { getProblems } from "@/features/dsa/data/get-problems";
import { averageTime, countByDifficulty, solvedInLastDays, topicCoverage } from "@/features/dsa/lib/stats";
import { formatMinutes } from "@/lib/format";
import { IS_SAMPLE_DATA, SAMPLE_TODAY } from "@/lib/sample-data";

const appModule = getModule("dsa");

export const metadata: Metadata = { title: appModule.title };

export default async function DsaPage() {
  const problems = await getProblems();
  const thisWeek = solvedInLastDays(problems, SAMPLE_TODAY, 7);
  const toRevisit = problems.filter((p) => p.status === "Revisit").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={appModule.title}
        description={appModule.description}
        actions={IS_SAMPLE_DATA ? <SampleDataBadge /> : null}
      />

      <section aria-label="DSA summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Problems solved" value={String(problems.length)} icon={CheckCircle2} />
        <StatCard label="This week" value={String(thisWeek)} change="Last 7 days" icon={TrendingUp} />
        <StatCard label="Avg. time" value={formatMinutes(averageTime(problems))} change="Per problem" icon={Clock} />
        <StatCard label="To revisit" value={String(toRevisit)} change="Marked for practice" icon={RotateCcw} />
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <DifficultySplit counts={countByDifficulty(problems)} />
        <div className="xl:col-span-2">
          <TopicCoverage topics={topicCoverage(problems)} />
        </div>
      </div>

      <ProblemLog problems={problems} />
    </div>
  );
}
