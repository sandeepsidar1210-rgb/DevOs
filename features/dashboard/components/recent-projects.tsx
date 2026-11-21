import { SectionCard } from "@/components/shared/section-card";
import { ProgressBar } from "@/components/shared/progress-bar";
import { formatRelativeDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProjectStatus, ProjectSummary } from "../types";

const statusStyle: Record<ProjectStatus, { dot: string; text: string }> = {
  Planning: { dot: "bg-subtle-foreground", text: "text-muted-foreground" },
  "In progress": { dot: "bg-primary", text: "text-primary" },
  Shipping: { dot: "bg-success", text: "text-success" },
  Paused: { dot: "bg-warning", text: "text-warning" },
};

interface RecentProjectsProps {
  projects: ProjectSummary[];
  referenceDate: string;
}

export function RecentProjects({ projects, referenceDate }: RecentProjectsProps) {
  return (
    <SectionCard title="Recent projects" description="Most recently active" contentClassName="px-0">
      <ul className="divide-y">
        {projects.map((p) => {
          const status = statusStyle[p.status];
          return (
            <li key={p.id} className="grid grid-cols-1 gap-3 px-5 py-3.5 sm:grid-cols-[1fr_9rem] sm:items-center sm:gap-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <span className={cn("flex shrink-0 items-center gap-1.5 text-xs", status.text)}>
                    <span className={cn("size-1.5 rounded-full", status.dot)} aria-hidden />
                    {p.status}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{p.description}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.stack.map((tech) => (
                    <span key={tech} className="rounded border bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-subtle-foreground">{formatRelativeDay(p.updatedAt, referenceDate)}</span>
                  <span className="font-mono text-muted-foreground tabular-nums">{p.progress}%</span>
                </div>
                <ProgressBar
                  value={p.progress}
                  label={`${p.name} progress`}
                  tone={p.status === "Paused" ? "muted" : p.status === "Shipping" ? "success" : "primary"}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
