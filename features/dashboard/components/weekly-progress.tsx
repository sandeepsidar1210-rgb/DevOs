import { Check } from "lucide-react";
import { SectionCard } from "@/components/shared/section-card";
import { ProgressBar } from "@/components/shared/progress-bar";
import type { ActivityDay, WeeklyTarget } from "../types";
import { formatWeekday } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DAILY_GOAL_MINUTES } from "../config";

interface WeeklyProgressProps {
  targets: WeeklyTarget[];
  /** Last 7 days of activity, used for the day-by-day strip. */
  week: ActivityDay[];
}

export function WeeklyProgress({ targets, week }: WeeklyProgressProps) {
  const overall = targets.reduce((sum, t) => sum + Math.min(t.current / t.target, 1), 0) / Math.max(targets.length, 1);

  return (
    <SectionCard
      title="Weekly progress"
      description={
        <>
          <span className="font-mono text-foreground tabular-nums">{Math.round(overall * 100)}%</span> of weekly targets
        </>
      }
    >
      {/* Day strip: filled when the 2h daily coding goal was met */}
      <div className="mb-5 grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const minutes = d.projects + d.dsa + d.learning;
          const hit = minutes >= DAILY_GOAL_MINUTES;
          return (
            <div key={d.date} className="flex flex-col items-center gap-1.5">
              <div
                title={`${minutes} min`}
                className={cn(
                  "grid h-8 w-full place-items-center rounded-md border",
                  hit ? "border-primary/40 bg-primary/15 text-primary" : "bg-muted/40 text-subtle-foreground",
                )}
              >
                {hit ? <Check className="size-3.5" aria-label="Daily goal met" /> : <span className="size-1 rounded-full bg-current" />}
              </div>
              <span className="text-[10px] text-subtle-foreground">{formatWeekday(d.date).slice(0, 2)}</span>
            </div>
          );
        })}
      </div>

      <ul className="space-y-4">
        {targets.map((t) => {
          const pct = (t.current / t.target) * 100;
          const complete = t.current >= t.target;
          return (
            <li key={t.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{t.label}</span>
                <span className="font-mono text-xs tabular-nums">
                  <span className={cn(complete ? "text-success" : "text-foreground")}>
                    {t.current}
                    {t.unit}
                  </span>
                  <span className="text-subtle-foreground">
                    {" "}
                    / {t.target}
                    {t.unit}
                  </span>
                </span>
              </div>
              <ProgressBar value={pct} label={t.label} tone={complete ? "success" : "primary"} />
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
