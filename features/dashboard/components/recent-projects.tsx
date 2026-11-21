"use client";

import Link from "next/link";
import { ArrowRight, FolderOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { ProgressBar } from "@/components/shared/progress-bar";
import { ProjectStatus, projectStatusStyle } from "@/features/projects/components/project-status";
import { projectProgress } from "@/features/projects/lib/progress";
import { useProjects } from "@/features/projects/store/projects-store";
import { useToday } from "@/hooks/use-today";
import { formatRelativeDay } from "@/lib/format";

/**
 * Client Component: reads the same projects store as the Projects page,
 * so creating or editing a project shows up here too.
 */
export function RecentProjects({ limit = 4 }: { limit?: number }) {
  const { projects: all, ready } = useProjects();
  const projects = all.slice(0, limit);
  const today = useToday();

  return (
    <SectionCard
      title="Recent projects"
      description="Most recently active"
      contentClassName="px-0"
      action={
        <Link
          href="/projects"
          className="flex items-center gap-1 rounded-sm text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all <ArrowRight className="size-3" aria-hidden />
        </Link>
      }
    >
      {!ready ? (
        <ul className="divide-y" aria-busy="true" aria-label="Loading projects">
          {Array.from({ length: limit }, (_, i) => (
            <li key={i} className="space-y-2 px-5 py-4">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </li>
          ))}
        </ul>
      ) : projects.length === 0 ? (
        <EmptyState icon={FolderOpen} title="No projects yet" description="Projects you add will appear here." className="border-t py-8" />
      ) : (
        <ul className="divide-y">
          {projects.map((p) => {
            const progress = projectProgress(p);
            return (
              <li key={p.id} className="grid grid-cols-1 gap-3 px-5 py-3.5 sm:grid-cols-[1fr_9rem] sm:items-center sm:gap-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <ProjectStatus status={p.status} />
                  </div>
                  {p.description && <p className="mt-0.5 truncate text-xs text-muted-foreground">{p.description}</p>}
                  {p.stack.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.stack.map((tech) => (
                        <span key={tech} className="rounded border bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-subtle-foreground">{formatRelativeDay(p.updatedAt, today)}</span>
                    <span className="font-mono text-muted-foreground tabular-nums">{progress}%</span>
                  </div>
                  <ProgressBar value={progress} label={`${p.name} progress`} tone={projectStatusStyle[p.status].tone} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
