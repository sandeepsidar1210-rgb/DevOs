"use client";

import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { CalendarClock, ExternalLink, MapPin, MessagesSquare, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DialogShell } from "@/components/shared/form-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { useDialogState } from "@/hooks/use-dialog-state";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteApplicationAction, moveApplicationAction } from "../actions";
import { groupByStage } from "../lib/pipeline";
import { applicationStages, pipelineStages, type Application, type ApplicationStage, type PipelineStage } from "../types";
import { ApplicationForm } from "./application-form";
import { InterviewRounds } from "./interview-rounds";

const stageAccent: Record<PipelineStage, string> = {
  Wishlist: "bg-subtle-foreground",
  Applied: "bg-chart-2",
  Assessment: "bg-chart-4",
  Interview: "bg-chart-1",
  Offer: "bg-success",
};

type DialogTarget = { type: "create" } | { type: "edit"; id: string } | { type: "rounds"; id: string } | { type: "delete"; id: string };

/**
 * The applications kanban. Cards move between stages by dragging, or with
 * the card's menu (keyboard and touch). Rejected ones are listed below.
 */
export function ApplicationBoard({ applications: serverApplications }: { applications: Application[] }) {
  const [applications, applyMove] = useOptimistic(serverApplications, (list: Application[], move: { id: string; stage: ApplicationStage }) =>
    list.map((a) => (a.id === move.id ? { ...a, stage: move.stage } : a)),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<ApplicationStage | null>(null);
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;
  const selected = target && target.type !== "create" ? applications.find((a) => a.id === target.id) : undefined;
  const groups = groupByStage(applications);
  const rejected = applications.filter((a) => a.stage === "Rejected");

  function move(id: string, stage: ApplicationStage) {
    const app = applications.find((a) => a.id === id);
    if (!app || app.stage === stage) return;
    startTransition(async () => {
      applyMove({ id, stage });
      const result = await moveApplicationAction(id, stage);
      if (!result.ok) setError(result.message ?? "Couldn't move the application.");
    });
  }

  const card = (app: Application) => (
    <li
      key={app.id}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", app.id)}
      className="cursor-grab rounded-lg border bg-card p-3 active:cursor-grabbing"
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{app.company}</p>
          <p className="truncate text-xs text-muted-foreground">{app.role}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${app.company}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => dialog.open({ type: "edit", id: app.id })}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => dialog.open({ type: "rounds", id: app.id })}>
              <MessagesSquare /> Interview rounds
            </DropdownMenuItem>
            {app.url && (
              <DropdownMenuItem asChild>
                <a href={app.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Job posting
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">Move to</DropdownMenuLabel>
            {applicationStages
              .filter((s) => s !== app.stage)
              .map((s) => (
                <DropdownMenuItem key={s} onSelect={() => move(app.id, s)}>
                  {s}
                </DropdownMenuItem>
              ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => dialog.open({ type: "delete", id: app.id })}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="mt-2 flex items-center gap-1 text-[11px] text-subtle-foreground">
        <MapPin className="size-3 shrink-0" aria-hidden />
        <span className="truncate">
          {app.location} · {formatShortDate(app.updatedAt)}
        </span>
      </p>
      {app.rounds.length > 0 && (
        <button type="button" onClick={() => dialog.open({ type: "rounds", id: app.id })} className="mt-1 text-[11px] text-primary hover:underline">
          {app.rounds.length} round{app.rounds.length === 1 ? "" : "s"}, {app.rounds.filter((r) => r.outcome === "Passed").length} passed
        </button>
      )}
      {app.nextStep && (
        <p className="mt-2 flex items-start gap-1.5 rounded-md bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">
          <CalendarClock className="mt-px size-3 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{app.nextStep}</span>
        </p>
      )}
    </li>
  );

  const dropZone = (stage: ApplicationStage) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(stage);
    },
    onDragLeave: () => setDragOver(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      move(e.dataTransfer.getData("text/plain"), stage);
    },
  });

  return (
    <section aria-labelledby="pipeline-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="pipeline-heading" className="text-sm font-medium">
          Pipeline
        </h2>
        <Button size="sm" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Add application
        </Button>
      </div>
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        <div className="grid min-w-[900px] grid-cols-5 gap-3">
          {pipelineStages.map((stage) => (
            <section
              key={stage}
              aria-label={`${stage} applications`}
              {...dropZone(stage)}
              className={cn("flex min-w-0 flex-col rounded-xl border bg-card/50", dragOver === stage && "border-primary")}
            >
              <header className="flex items-center gap-2 px-3 py-2.5">
                <span className={cn("size-1.5 rounded-full", stageAccent[stage])} aria-hidden />
                <h3 className="text-xs font-medium">{stage}</h3>
                <span className="ml-auto font-mono text-xs text-subtle-foreground">{groups[stage].length}</span>
              </header>
              <ul className="flex-1 space-y-2 px-2 pb-2">
                {groups[stage].length === 0 && <li className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-subtle-foreground">Empty</li>}
                {groups[stage].map(card)}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <details {...dropZone("Rejected")} className={cn("rounded-xl border bg-card/50 px-3 py-2.5", dragOver === "Rejected" && "border-primary")}>
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Rejected ({rejected.length})</summary>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{rejected.map(card)}</ul>
      </details>

      <DialogShell
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        title={selected ? "Edit application" : "Add application"}
        description="Track where you applied and what happens next."
      >
        <ApplicationForm key={selected?.id ?? "new"} application={selected} onDone={dialog.close} />
      </DialogShell>
      <DialogShell
        open={dialog.isOpen("rounds") && Boolean(selected)}
        onOpenChange={(open) => !open && dialog.close()}
        title={`Interview rounds${selected ? `: ${selected.company}` : ""}`}
        description="Log each round, its result and your notes."
      >
        {selected && <InterviewRounds application={selected} />}
      </DialogShell>
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete application?"
        description={selected ? `${selected.company} (${selected.role}) and its interview rounds will be permanently deleted.` : null}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!selected) return;
          const result = await deleteApplicationAction(selected.id);
          if (!result.ok) setError(result.message ?? "Couldn't delete the application.");
        }}
      />
    </section>
  );
}
