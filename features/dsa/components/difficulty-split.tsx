import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { difficulties, type Difficulty } from "../types";
import { difficultyStyle } from "./difficulty-badge";

/** One stacked horizontal bar + a legend row with counts and percentages. */
export function DifficultySplit({ counts }: { counts: Record<Difficulty, number> }) {
  const total = difficulties.reduce((sum, d) => sum + counts[d], 0);
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

  return (
    <SectionCard title="Difficulty split" description={`${total} problems`}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={difficulties.map((d) => `${d}: ${counts[d]}`).join(", ")}>
        {difficulties.map((d) => (
          <div key={d} className={cn("h-full", difficultyStyle[d].bar)} style={{ width: `${pct(counts[d])}%` }} />
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3">
        {difficulties.map((d) => (
          <div key={d} className="space-y-1">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 rounded-full", difficultyStyle[d].bar)} aria-hidden />
              {d}
            </dt>
            <dd className="font-mono text-xl font-semibold tabular-nums">
              {counts[d]}
              <span className="ml-1.5 text-xs font-normal text-subtle-foreground">{Math.round(pct(counts[d]))}%</span>
            </dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}
