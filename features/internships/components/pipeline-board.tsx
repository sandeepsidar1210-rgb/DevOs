import { CalendarClock, MapPin } from "lucide-react";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { groupByStage } from "../lib/pipeline";
import { pipelineStages, type Application, type PipelineStage } from "../types";

const stageAccent: Record<PipelineStage, string> = {
  Wishlist: "bg-subtle-foreground",
  Applied: "bg-chart-2",
  Assessment: "bg-chart-4",
  Interview: "bg-chart-1",
  Offer: "bg-success",
};

/**
 * Read-only kanban. Columns scroll horizontally on small screens; on large
 * screens all five fit. Drag-and-drop between stages comes with mutations
 * in Milestone 6.
 */
export function PipelineBoard({ applications }: { applications: Application[] }) {
  const groups = groupByStage(applications);

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-[900px] grid-cols-5 gap-3">
        {pipelineStages.map((stage) => (
          <section key={stage} aria-label={`${stage} applications`} className="flex flex-col rounded-xl border bg-card/50">
            <header className="flex items-center gap-2 px-3 py-2.5">
              <span className={cn("size-1.5 rounded-full", stageAccent[stage])} aria-hidden />
              <h3 className="text-xs font-medium">{stage}</h3>
              <span className="ml-auto font-mono text-xs text-subtle-foreground">{groups[stage].length}</span>
            </header>
            <ul className="flex-1 space-y-2 px-2 pb-2">
              {groups[stage].length === 0 && (
                <li className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-subtle-foreground">Empty</li>
              )}
              {groups[stage].map((app) => (
                <li key={app.id} className="rounded-lg border bg-card p-3">
                  <p className="truncate text-sm font-medium">{app.company}</p>
                  <p className="truncate text-xs text-muted-foreground">{app.role}</p>
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-subtle-foreground">
                    <MapPin className="size-3" aria-hidden />
                    {app.location} · {formatShortDate(app.updatedAt)}
                  </p>
                  {app.nextStep && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-md bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">
                      <CalendarClock className="mt-px size-3 shrink-0" aria-hidden />
                      {app.nextStep}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
