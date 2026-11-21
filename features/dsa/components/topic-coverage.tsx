import { SectionCard } from "@/components/shared/section-card";
import type { TopicCount } from "../types";

/** Horizontal bars, scaled to the most-practised topic. */
export function TopicCoverage({ topics, limit = 8 }: { topics: TopicCount[]; limit?: number }) {
  const shown = topics.slice(0, limit);
  const max = Math.max(1, ...shown.map((t) => t.count));

  return (
    <SectionCard title="Topic coverage" description={`Top ${shown.length} of ${topics.length} topics practised`}>
      <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {shown.map((t) => (
          <li key={t.topic} className="grid grid-cols-[7.5rem_1fr_1.5rem] items-center gap-3 text-sm">
            <span className="truncate text-muted-foreground">{t.topic}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-chart-2" style={{ width: `${(t.count / max) * 100}%` }} />
            </span>
            <span className="text-right font-mono text-xs tabular-nums">{t.count}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
