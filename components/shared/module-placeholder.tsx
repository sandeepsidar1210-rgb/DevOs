import { CircleDashed } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { AppModule } from "@/config/modules";
import { PageHeader } from "./page-header";

/** Honest "not built yet" page for modules scheduled in later milestones. */
export function ModulePlaceholder({ module: appModule }: { module: AppModule }) {
  const Icon = appModule.icon;
  return (
    <div className="space-y-6">
      <PageHeader title={appModule.title} description={appModule.description} />
      <Card className="items-center gap-0 border-dashed px-6 py-14 text-center shadow-none">
        <div className="grid size-11 place-items-center rounded-xl border bg-muted/50">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </div>
        <h2 className="mt-4 text-sm font-medium">Planned for Milestone {appModule.milestone}</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          This module isn&apos;t built yet. Here&apos;s what it will include:
        </p>
        <ul className="mt-5 space-y-2 text-left">
          {appModule.plannedFeatures.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
              <CircleDashed className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
              {f}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
