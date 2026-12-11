"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { FolderOpen, GitBranch, MoreHorizontal, Pencil, Plus, SearchX, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DialogShell } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SearchInput } from "@/components/shared/search-input";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useDialogState } from "@/hooks/use-dialog-state";
import { dateKeyInZone } from "@/lib/dates";
import { formatRelativeDay } from "@/lib/format";
import { searchProjects } from "../lib/mutations";
import { projectProgress } from "../lib/progress";
import { createProjectAction, deleteProjectAction, setTaskDoneAction, updateProjectAction } from "../actions";
import { projectStatuses, type Project, type ProjectStatus as Status } from "../types";
import { LinkRepositoryForm } from "./link-repository-form";
import { ProjectFormDialog } from "./project-form-dialog";
import { ProjectStatus, projectStatusStyle } from "./project-status";

type Filter = Status | "All";

/** What the open dialog is about. One piece of state instead of several booleans. */
type DialogTarget = { type: "create" } | { type: "edit"; project: Project } | { type: "delete"; project: Project } | { type: "repository"; project: Project };

interface ProjectManagerProps {
  /** Fetched on the server; refreshed automatically after each Server Action. */
  projects: Project[];
  /** Today's date (YYYY-MM-DD, user's time zone) from the server, for "Updated 3d ago" labels. */
  today: string;
  /** The user's time zone, to put each `updatedAt` on their local day. */
  timeZone: string;
  /** Synced GitHub repositories a project can be linked to. */
  repositories: { id: string; name: string }[];
}

type OptimisticAction = { type: "setTask"; projectId: string; taskId: string; done: boolean };

/** Apply a change to the local copy immediately, before the server confirms it. */
function applyOptimistic(projects: Project[], action: OptimisticAction): Project[] {
  return projects.map((p) =>
    p.id === action.projectId ? { ...p, tasks: p.tasks.map((t) => (t.id === action.taskId ? { ...t, done: action.done } : t)) } : p,
  );
}

export function ProjectManager({ projects: serverProjects, today, timeZone, repositories }: ProjectManagerProps) {
  // useOptimistic shows the expected result right away; when the action's
  // refresh() delivers new server data, React swaps the real data in.
  const [projects, addOptimistic] = useOptimistic(serverProjects, applyOptimistic);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;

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

  function toggleTask(projectId: string, taskId: string) {
    // Send the state the user sees being set, so repeated or racing clicks stay consistent.
    const current = projects.find((p) => p.id === projectId)?.tasks.find((t) => t.id === taskId);
    if (!current) return;
    const done = !current.done;
    startTransition(async () => {
      addOptimistic({ type: "setTask", projectId, taskId, done });
      const result = await setTaskDoneAction(projectId, taskId, done);
      if (!result.ok) setError(result.message ?? "Couldn't update the task.");
    });
  }

  async function deleteProject(id: string) {
    const result = await deleteProjectAction(id);
    if (!result.ok) setError(result.message ?? "Couldn't delete the project.");
  }
  const isFiltered = query.trim() !== "" || filter !== "All";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <SearchInput label="Search projects" placeholder="Search name, description or stack…" value={query} onChange={setQuery} className="min-w-0 flex-1 sm:max-w-xs" />
        <div className="ml-auto flex shrink-0 gap-2">
          <Button size="sm" onClick={() => dialog.open({ type: "create" })}>
            <Plus /> New project
          </Button>
        </div>
      </div>
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <SegmentedControl size="md" label="Filter by status" options={options} value={filter} onChange={setFilter} />
      </div>

      {projects.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <EmptyState
            icon={FolderOpen}
            title="No projects yet"
            description="Create your first project to track its stack and tasks."
            action={
              <Button size="sm" onClick={() => dialog.open({ type: "create" })}>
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
                timeZone={timeZone}
                onToggleTask={(taskId) => toggleTask(p.id, taskId)}
                onEdit={() => dialog.open({ type: "edit", project: p })}
                onLinkRepository={() => dialog.open({ type: "repository", project: p })}
                onDelete={() => dialog.open({ type: "delete", project: p })}
              />
            </li>
          ))}
        </ul>
      )}

      <ProjectFormDialog
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        project={target?.type === "edit" ? target.project : undefined}
        otherNames={otherNames(target?.type === "edit" ? target.project.id : undefined)}
        onSave={(values) => (target?.type === "edit" ? updateProjectAction(target.project.id, values) : createProjectAction(values))}
      />
      <DialogShell
        open={dialog.isOpen("repository")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Link a GitHub repository"
        description={target?.type === "repository" ? `The public repository behind ${target.project.name}.` : ""}
      >
        {target?.type === "repository" && <LinkRepositoryForm project={target.project} repositories={repositories} onDone={dialog.close} />}
      </DialogShell>
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete project?"
        description={
          target?.type === "delete" && (
            <>
              <span className="font-medium text-foreground">{target.project.name}</span> and its {target.project.tasks.length} tasks will be
              permanently deleted. This can&apos;t be undone.
            </>
          )
        }
        confirmLabel="Delete project"
        destructive
        onConfirm={() => (target?.type === "delete" ? deleteProject(target.project.id) : undefined)}
      />
    </div>
  );
}

interface ProjectCardProps {
  project: Project;
  today: string;
  timeZone: string;
  onToggleTask: (taskId: string) => void;
  onEdit: () => void;
  onLinkRepository: () => void;
  onDelete: () => void;
}

function ProjectCard({ project: p, today, timeZone, onToggleTask, onEdit, onLinkRepository, onDelete }: ProjectCardProps) {
  const progress = projectProgress(p);
  const completed = p.tasks.filter((t) => t.done);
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
            <DropdownMenuItem onSelect={onLinkRepository}>
              <GitBranch /> Link repository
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
            <span className="font-mono text-foreground tabular-nums">{completed.length}</span>/{p.tasks.length} tasks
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
                  <Checkbox checked={false} onCheckedChange={() => onToggleTask(t.id)} aria-label={`Mark "${t.title}" done`} />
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
        {completed.length > 0 && (
          // Finished tasks stay out of the way but can be unticked here.
          <details className="mt-2">
            <summary className="w-fit cursor-pointer rounded text-xs text-muted-foreground hover:text-foreground">
              {completed.length} completed
            </summary>
            <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto px-1.5">
              {completed.map((t) => (
                <li key={t.id}>
                  <label className="-mx-1.5 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-accent/50">
                    <Checkbox checked onCheckedChange={() => onToggleTask(t.id)} aria-label={`Mark "${t.title}" not done`} />
                    <span className="truncate text-muted-foreground line-through">{t.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {p.repository && (
        <a href={p.repository.url} target="_blank" rel="noopener noreferrer" className="mt-4 flex w-fit max-w-full items-center gap-1.5 text-xs text-primary hover:underline">
          <GitBranch className="size-3 shrink-0" aria-hidden /> <span className="truncate">{p.repository.name}</span>
        </a>
      )}
      <p className="mt-4 text-xs text-subtle-foreground">Updated {formatRelativeDay(dateKeyInZone(p.updatedAt, timeZone), today).toLowerCase()}</p>
    </Card>
  );
}
