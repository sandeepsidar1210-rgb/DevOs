"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Circle, FolderOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { formatRelativeDay } from "@/lib/format";
import { projectProgress } from "../lib/progress";
import { projectStatuses, type Project, type ProjectStatus as Status } from "../types";
import { ProjectStatus, projectStatusStyle } from "./project-status";

type Filter = Status | "All";

interface ProjectBoardProps {
  projects: Project[];
  referenceDate: string;
}

export function ProjectBoard({ projects, referenceDate }: ProjectBoardProps) {
  const [filter, setFilter] = useState<Filter>("All");

  // Show the count next to each status so empty filters are obvious before clicking.
  const options = useMemo(
    () => [
      { value: "All" as Filter, label: `All · ${projects.length}` },
      ...projectStatuses.map((s) => ({ value: s as Filter, label: `${s} · ${projects.filter((p) => p.status === s).length}` })),
    ],
    [projects],
  );

  const visible = filter === "All" ? projects : projects.filter((p) => p.status === filter);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <SegmentedControl size="md" label="Filter by status" options={options} value={filter} onChange={setFilter} />
      </div>

      {visible.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <EmptyState icon={FolderOpen} title={`No ${filter.toLowerCase()} projects`} />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((p) => (
            <li key={p.id}>
              <ProjectCard project={p} referenceDate={referenceDate} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProjectCard({ project: p, referenceDate }: { project: Project; referenceDate: string }) {
  const progress = projectProgress(p);
  const done = p.tasks.filter((t) => t.done).length;
  const upNext = p.tasks.filter((t) => !t.done).slice(0, 3);

  return (
    <Card className="h-full gap-0 p-5 shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium">{p.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>
        </div>
        <ProjectStatus status={p.status} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {p.stack.map((tech) => (
          <span key={tech} className="rounded border bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
            {tech}
          </span>
        ))}
      </div>

      <div className="mt-5 space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">
            <span className="font-mono text-foreground tabular-nums">{done}</span>/{p.tasks.length} tasks
          </span>
          <span className="font-mono text-muted-foreground tabular-nums">{progress}%</span>
        </div>
        <ProgressBar value={progress} label={`${p.name} progress`} tone={projectStatusStyle[p.status].tone} />
      </div>

      <div className="mt-5 flex-1 border-t pt-4">
        <p className="mb-2 text-[11px] font-medium tracking-wider text-subtle-foreground uppercase">
          {upNext.length > 0 ? "Up next" : "All tasks done"}
        </p>
        <ul className="space-y-1.5">
          {upNext.length > 0 ? (
            upNext.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-sm">
                <Circle className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
                <span className="truncate">{t.title}</span>
              </li>
            ))
          ) : (
            <li className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-3.5" aria-hidden /> Ready to ship
            </li>
          )}
        </ul>
      </div>

      <p className="mt-4 text-xs text-subtle-foreground">Updated {formatRelativeDay(p.updatedAt, referenceDate).toLowerCase()}</p>
    </Card>
  );
}
