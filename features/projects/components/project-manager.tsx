"use client";

import { useMemo, useState } from "react";
import { FolderOpen, MoreHorizontal, Pencil, Plus, RotateCcw, SearchX, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SearchInput } from "@/components/shared/search-input";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useToday } from "@/hooks/use-today";
import { formatRelativeDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { searchProjects } from "../lib/mutations";
import { projectProgress } from "../lib/progress";
import { projectActions, useProjects } from "../store/projects-store";
import { projectStatuses, type Project, type ProjectStatus as Status } from "../types";
import { ProjectFormDialog } from "./project-form-dialog";
import { ProjectStatus, projectStatusStyle } from "./project-status";

type Filter = Status | "All";

/** Which dialog is open. One piece of state instead of several booleans. */
type DialogState = { type: "none" } | { type: "create" } | { type: "edit"; project: Project } | { type: "delete"; project: Project } | { type: "reset" };

export function ProjectManager() {
  const { projects, ready } = useProjects();
  const today = useToday();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [dialog, setDialog] = useState<DialogState>({ type: "none" });
  const close = () => setDialog({ type: "none" });

  // Search first, then show per-status counts for the search results.
  const searched = useMemo(() => searchProjects(projects, query), [projects, query]);
  const visible = filter === "All" ? searched : searched.filter((p) => p.status === filter);
  const options = useMemo(
    () => [
      { value: "All" as Filter, label: `All · ${searched.length}` },
      ...projectStatuses.map((s) => ({ value: s as Filter, label: `${s} · ${searched.filter((p) => p.status === s).length}` })),
    ],
    [searched],
  );

  const otherNames = (exceptId?: string) => projects.filter((p) => p.id !== exceptId).map((p) => p.name);
  const isFiltered = query.trim() !== "" || filter !== "All";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <SearchInput label="Search projects" placeholder="Search name, description or stack…" value={query} onChange={setQuery} className="min-w-0 flex-1 sm:max-w-xs" />
        <div className="ml-auto flex shrink-0 gap-2">
          <Button size="sm" onClick={() => setDialog({ type: "create" })}>
            <Plus /> New project
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label="More project actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setDialog({ type: "reset" })}>
                <RotateCcw /> Reset to sample data
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <SegmentedControl size="md" label="Filter by status" options={options} value={filter} onChange={setFilter} />
      </div>

      {!ready ? (
        <ProjectGridSkeleton />
      ) : projects.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <EmptyState
            icon={FolderOpen}
            title="No projects yet"
            description="Create your first project to track its stack and tasks."
            action={
              <Button size="sm" onClick={() => setDialog({ type: "create" })}>
                <Plus /> New project
              </Button>
            }
          />
        </Card>
      ) : visible.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <EmptyState
            icon={SearchX}
            title="No projects match"
            description="Try a different search or status."
            action={
              isFiltered && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setFilter("All");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((p) => (
            <li key={p.id}>
              <ProjectCard
                project={p}
                today={today}
                onEdit={() => setDialog({ type: "edit", project: p })}
                onDelete={() => setDialog({ type: "delete", project: p })}
              />
            </li>
          ))}
        </ul>
      )}

      <ProjectFormDialog
        open={dialog.type === "create" || dialog.type === "edit"}
        onOpenChange={(open) => !open && close()}
        project={dialog.type === "edit" ? dialog.project : undefined}
        otherNames={otherNames(dialog.type === "edit" ? dialog.project.id : undefined)}
        onSave={(input) => (dialog.type === "edit" ? projectActions.update(dialog.project.id, input) : projectActions.create(input))}
      />
      <ConfirmDialog
        open={dialog.type === "delete"}
        onOpenChange={(open) => !open && close()}
        title="Delete project?"
        description={
          dialog.type === "delete" && (
            <>
              <span className="font-medium text-foreground">{dialog.project.name}</span> and its {dialog.project.tasks.length} tasks will be removed
              from this browser. This can&apos;t be undone.
            </>
          )
        }
        confirmLabel="Delete project"
        destructive
        onConfirm={() => dialog.type === "delete" && projectActions.remove(dialog.project.id)}
      />
      <ConfirmDialog
        open={dialog.type === "reset"}
        onOpenChange={(open) => !open && close()}
        title="Reset to sample data?"
        description="All your project changes in this browser will be replaced with the original sample projects."
        confirmLabel="Reset projects"
        destructive
        onConfirm={projectActions.resetToSample}
      />
    </div>
  );
}

function ProjectGridSkeleton() {
  return (
    <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy="true" aria-label="Loading projects">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i}>
          <Card className="gap-3 p-5 shadow-none">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="mt-4 h-1.5 w-full" />
            <Skeleton className="mt-4 h-3 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </Card>
        </li>
      ))}
    </ul>
  );
}

interface ProjectCardProps {
  project: Project;
  today: string;
  onEdit: () => void;
  onDelete: () => void;
}

function ProjectCard({ project: p, today, onEdit, onDelete }: ProjectCardProps) {
  const progress = projectProgress(p);
  const done = p.tasks.filter((t) => t.done).length;
  const upNext = p.tasks.filter((t) => !t.done).slice(0, 3);

  return (
    <Card className="h-full gap-0 p-5 shadow-none">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-sm font-medium">{p.name}</h3>
            <ProjectStatus status={p.status} />
          </div>
          {p.description && <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" className="-mt-0.5 -mr-1.5" aria-label={`Actions for ${p.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {p.stack.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {p.stack.map((tech) => (
            <span key={tech} className="rounded border bg-muted/50 px-1.5 py-px font-mono text-[10px] text-muted-foreground">
              {tech}
            </span>
          ))}
        </div>
      )}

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
          {p.tasks.length === 0 ? "No tasks yet" : upNext.length > 0 ? "Up next" : "All tasks done"}
        </p>
        {upNext.length > 0 ? (
          <ul className="space-y-0.5">
            {upNext.map((t) => (
              <li key={t.id}>
                <label className="-mx-1.5 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-accent/50">
                  <Checkbox checked={false} onCheckedChange={() => projectActions.toggleTask(p.id, t.id)} aria-label={`Mark "${t.title}" done`} />
                  <span className="truncate">{t.title}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          p.tasks.length === 0 && (
            <button type="button" onClick={onEdit} className="text-sm text-primary underline-offset-4 hover:underline">
              Add tasks
            </button>
          )
        )}
      </div>

      <p className={cn("mt-4 text-xs text-subtle-foreground")}>Updated {formatRelativeDay(p.updatedAt, today).toLowerCase()}</p>
    </Card>
  );
}
