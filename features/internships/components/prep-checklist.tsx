import { CheckCircle2, Circle } from "lucide-react";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { prepAreas, type PrepItem } from "../types";

/** Read-only for now; ticking items off arrives with Server Actions (Milestone 6). */
export function PrepChecklist({ items }: { items: PrepItem[] }) {
  const done = items.filter((i) => i.done).length;

  return (
    <SectionCard
      title="Preparation checklist"
      description={
        <span className="font-mono tabular-nums">
          {done} of {items.length} done
        </span>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        {prepAreas.map((area) => {
          const areaItems = items.filter((i) => i.area === area);
          const areaDone = areaItems.filter((i) => i.done).length;
          return (
            <div key={area}>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="text-xs font-medium text-muted-foreground">{area}</h3>
                <span className="font-mono text-[11px] text-subtle-foreground tabular-nums">
                  {areaDone}/{areaItems.length}
                </span>
              </div>
              <ProgressBar
                value={(areaDone / Math.max(areaItems.length, 1)) * 100}
                label={`${area} progress`}
                tone={areaDone === areaItems.length ? "success" : "primary"}
                className="mb-3"
              />
              <ul className="space-y-1.5">
                {areaItems.map((item) => (
                  <li key={item.id} className="flex items-center gap-2 text-sm">
                    {item.done ? (
                      <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-label="Done" />
                    ) : (
                      <Circle className="size-3.5 shrink-0 text-subtle-foreground" aria-label="Not done" />
                    )}
                    <span className={cn(item.done && "text-subtle-foreground")}>{item.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
