import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckCircle2, Clock, RotateCcw, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { getModule } from "@/config/modules";
import { DifficultySplit } from "@/features/dsa/components/difficulty-split";
import { ProblemLog } from "@/features/dsa/components/problem-log";
import { TopicCoverage } from "@/features/dsa/components/topic-coverage";
import { practiceView } from "@/features/dsa/data/practice";
import { retryDatabaseRead } from "@/lib/server/read-retry";
import { Practice } from "@/features/dsa/components/practice";
import { averageSolveTime, isSolvedOutcome } from "@/features/dsa/lib/problems";
import { formatMinutes } from "@/lib/format";
import { getCurrentUserId } from "@/lib/server/current-user";

const appModule = getModule("dsa");

export const metadata: Metadata = { title: appModule.title };

export default function DsaPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Suspense fallback={<DsaSkeleton />}>
        <DsaContent />
      </Suspense>
    </div>
  );
}

async function DsaContent() {
  const userId = await getCurrentUserId();
  const { problems, today, timeZone, tracking, metrics, solved } = await retryDatabaseRead(() => practiceView(userId));
  const timed = problems.some((p) =>
    p.attempts.some((a) => isSolvedOutcome(a.outcome) && a.submission?.minutesKnown !== false),
  );

  return (
    <div className="space-y-6">
      <section aria-label="DSA summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Problems solved" value={String(solved)} change={problems.length > solved ? `${problems.length - solved} unsolved` : undefined} icon={CheckCircle2} />
        <StatCard label="This week" value={String(metrics.weekly)} change="Last 7 days" icon={TrendingUp} />
        <StatCard label="Avg. time" value={timed ? formatMinutes(averageSolveTime(problems)) : "—"} change="Timed solves only" icon={Clock} />
        <StatCard label="To revisit" value={String(metrics.revisits)} change="Marked for practice" icon={RotateCcw} />
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <DifficultySplit counts={metrics.difficulty} />
        <div className="xl:col-span-2">
          <TopicCoverage topics={metrics.topics} />
        </div>
      </div>

      <Practice state={tracking} stats={metrics} timeZone={timeZone}/>
      <ProblemLog problems={problems} today={today} />
    </div>
  );
}

function DsaSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading DSA tracker">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[106px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl xl:col-span-2" />
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
