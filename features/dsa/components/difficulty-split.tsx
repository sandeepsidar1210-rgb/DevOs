import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { difficulties, type Difficulty } from "../types";
import { difficultyStyle } from "./difficulty-badge";

/** One stacked horizontal bar + a legend row with counts and percentages. */
export function DifficultySplit({ counts }: { counts: Partial<Record<Difficulty, number>> }) {
  const levels: Difficulty[] = counts.Unknown ? [...difficulties, "Unknown"] : [...difficulties];
  const total = levels.reduce((sum, d) => sum + (counts[d] ?? 0), 0);
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

  return (
    <SectionCard title="Difficulty split" description={`${total} problems`}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={levels.map((d) => `${d}: ${(counts[d] ?? 0)}`).join(", ")}>
        {levels.map((d) => (
          <div key={d} className={cn("h-full", difficultyStyle[d].bar)} style={{ width: `${pct((counts[d] ?? 0))}%` }} />
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3">
        {levels.map((d) => (
          <div key={d} className="space-y-1">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 rounded-full", difficultyStyle[d].bar)} aria-hidden />
              {d}
            </dt>
            <dd className="font-mono text-xl font-semibold tabular-nums">
              {(counts[d] ?? 0)}
              <span className="ml-1.5 text-xs font-normal text-subtle-foreground">{Math.round(pct((counts[d] ?? 0)))}%</span>
            </dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}
