"use client";

import { Fragment, useMemo, useOptimistic, useState, useTransition } from "react";
import { ChevronRight, ExternalLink, ListPlus, MoreHorizontal, Pencil, Plus, RotateCcw, SearchX, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SearchInput } from "@/components/shared/search-input";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useDialogState } from "@/hooks/use-dialog-state";
import type { ActionResult } from "@/lib/action-result";
import { formatMinutes, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteAttemptAction, deleteProblemAction, setRevisitAction } from "../actions";
import { filterProblems, problemStatus, problemSummary } from "../lib/problems";
import { platforms, type AttemptEntry, type AttemptOutcome, type Platform, type UserProblem, type UserProblemFilters } from "../types";
import { AttemptDialog, LogProblemDialog, ProblemDetailsDialog } from "./dsa-dialogs";
import { Journal } from "./practice";
import { sourceName } from "@/shared/practice";
import { DifficultyBadge } from "./difficulty-badge";

const difficultyOptions = [
  { value: "All", label: "All" },
  { value: "Easy", label: "Easy" },
  { value: "Medium", label: "Medium" },
  { value: "Hard", label: "Hard" },
  { value: "Unknown", label: "Unknown" },
] as const;

const statusOptions = [
  { value: "All", label: "All" },
  { value: "Solved", label: "Solved" },
  { value: "Revisit", label: "Revisit" },
  { value: "Unsolved", label: "Unsolved" },
] as const;

const initialFilters: UserProblemFilters = { query: "", difficulty: "All", status: "All", platform: "All" };

const outcomeClass: Record<AttemptOutcome, string> = {
  Solved: "text-success",
  "Solved with help": "text-warning",
  "Not solved": "text-destructive",
};

type Optimistic = { type: "revisit"; id: string; revisit: boolean } | { type: "remove"; id: string } | { type: "removeAttempt"; id: string };

function applyOptimistic(problems: UserProblem[], op: Optimistic): UserProblem[] {
  switch (op.type) {
    case "revisit":
      return problems.map((p) => (p.id === op.id ? { ...p, revisit: op.revisit } : p));
    case "remove":
      return problems.filter((p) => p.id !== op.id);
    case "removeAttempt":
      return problems.map((p) => ({ ...p, attempts: p.attempts.filter((a) => a.id !== op.id) }));
  }
}

type DialogTarget =
  | { type: "log" }
  | { type: "details"; problem: UserProblem }
  | { type: "attempt"; problem: UserProblem; attempt?: AttemptEntry }
  | { type: "deleteProblem"; problem: UserProblem }
  | { type: "deleteAttempt"; problem: UserProblem; attempt: AttemptEntry };

interface ProblemLogProps {
  problems: UserProblem[];
  /** Today in the user's time zone (default date; latest allowed date). */
  today: string;
}

/**
 * The user's problems, one row per problem, expandable to its attempts.
 * Filtering happens in the browser (the list is already on the page).
 * Every change is a Server Action; Revisit and deletes show immediately.
 */
export function ProblemLog({ problems: serverProblems, today }: ProblemLogProps) {
  const [problems, addOptimistic] = useOptimistic(serverProblems, applyOptimistic);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState(initialFilters);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;

  const visible = useMemo(() => filterProblems(problems, filters), [problems, filters]);
  const usedPlatforms = useMemo(() => platforms.filter((pl) => problems.some((p) => p.platform === pl)), [problems]);
  const isFiltered = filters.query !== "" || filters.difficulty !== "All" || filters.status !== "All" || filters.platform !== "All";

  function run(op: Optimistic, action: () => Promise<ActionResult>, fallback: string) {
    setError(null);
    startTransition(async () => {
      addOptimistic(op);
      const result = await action();
      if (!result.ok) setError(result.message ?? fallback);
    });
  }

  const toggleExpanded = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <SectionCard
      title="Problem log"
      description={problems.length === 0 ? "Nothing logged yet" : `${visible.length} of ${problems.length} problems`}
      contentClassName="px-0"
      action={
        <Button size="sm" onClick={() => dialog.open({ type: "log" })}>
          <Plus /> Log problem
        </Button>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mx-5 mb-3" />

      {problems.length === 0 ? (
        <EmptyState
          icon={ListPlus}
          title="No problems logged yet"
          description="Log what you solve (or attempt) to track difficulty, topics and progress."
          action={
            <Button size="sm" variant="outline" onClick={() => dialog.open({ type: "log" })}>
              <Plus /> Log your first problem
            </Button>
          }
          className="border-t"
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 px-5 pb-3 lg:flex-row lg:items-center">
            <SearchInput
              label="Search problems"
              placeholder="Search title or topic…"
              value={filters.query}
              onChange={(query) => setFilters((f) => ({ ...f, query }))}
              className="lg:w-64"
            />
            <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
              {usedPlatforms.length > 1 && (
                <Select value={filters.platform} onValueChange={(v) => setFilters((f) => ({ ...f, platform: v as Platform | "All" }))}>
                  <SelectTrigger size="sm" aria-label="Filter by platform" className="w-[150px]">
                    <SelectValue>{filters.platform === "All" ? "All platforms" : filters.platform}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All platforms</SelectItem>
                    {usedPlatforms.map((pl) => (
                      <SelectItem key={pl} value={pl}>
                        {pl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <SegmentedControl size="md" label="Filter by difficulty" options={difficultyOptions} value={filters.difficulty} onChange={(difficulty) => setFilters((f) => ({ ...f, difficulty }))} />
              <SegmentedControl size="md" label="Filter by status" options={statusOptions} value={filters.status} onChange={(status) => setFilters((f) => ({ ...f, status }))} />
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No problems match"
              description="Try a different search or clear the filters."
              action={
                isFiltered && (
                  <button type="button" onClick={() => setFilters(initialFilters)} className="text-sm text-primary underline-offset-4 hover:underline">
                    Clear filters
                  </button>
                )
              }
              className="border-t"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Problem</TableHead>
                  <TableHead>Difficulty</TableHead>
                  <TableHead className="hidden md:table-cell">Topics</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Best</TableHead>
                  <TableHead className="text-right">Last</TableHead>
                  <TableHead className="w-10 pr-5">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((p) => {
                  const summary = problemSummary(p);
                  const status = problemStatus(p);
                  const open = expanded.has(p.id);
                  return (
                    <Fragment key={p.id}>
                      <TableRow data-state={open ? "selected" : undefined}>
                        <TableCell className="pl-3 whitespace-normal">
                          <div className="flex items-start gap-1">
                            <button
                              type="button"
                              onClick={() => toggleExpanded(p.id)}
                              aria-expanded={open}
                              // Points at the attempt list only while it exists.
                              aria-controls={open ? `attempts-${p.id}` : undefined}
                              aria-label={`${open ? "Hide" : "Show"} attempts for ${p.title}`}
                              className="mt-0.5 rounded p-0.5 text-subtle-foreground hover:bg-accent hover:text-foreground"
                            >
                              <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} aria-hidden />
                            </button>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium break-words">{p.title}</span>
                                <span className="text-xs text-muted-foreground">{p.imported?"Imported":"Manual"}{p.externalProblemId && " · #"+p.externalProblemId} · {p.learning}</span>
                                {status === "Revisit" && <RotateCcw className="size-3 shrink-0 text-warning" aria-label="Marked to revisit" />}
                                {status === "Unsolved" && <span className="rounded bg-destructive/10 px-1.5 py-px text-[10px] font-medium text-destructive">Unsolved</span>}
                                {p.url && (
                                  <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open ${p.title} on ${p.platform}`} className="text-subtle-foreground hover:text-foreground">
                                    <ExternalLink className="size-3" aria-hidden />
                                  </a>
                                )}
                              </div>
                              <span className="text-xs text-subtle-foreground">
                                {p.platform} · {summary.attemptCount} {summary.attemptCount === 1 ? "attempt" : "attempts"}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <DifficultyBadge difficulty={p.difficulty} />
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {p.topics.map((t) => (
                              <span key={t} className="rounded border bg-muted/50 px-1.5 py-px text-[11px] text-muted-foreground">
                                {t}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-right font-mono text-xs text-muted-foreground tabular-nums sm:table-cell">
                          {summary.bestMinutes === null ? "—" : formatMinutes(summary.bestMinutes)}
                        </TableCell>
                        <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground">{summary.lastDate ? formatShortDate(summary.lastDate) : "—"}</TableCell>
                        <TableCell className="pr-5">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${p.title}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => dialog.open({ type: "attempt", problem: p })}>
                                <Plus /> Add attempt
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => dialog.open({ type: "details", problem: p })}>
                                <Pencil /> Edit details
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => run({ type: "revisit", id: p.id, revisit: !p.revisit }, () => setRevisitAction(p.id, !p.revisit), "Couldn't update the problem.")}>
                                <RotateCcw /> {p.revisit ? "Unmark revisit" : "Mark to revisit"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => dialog.open({ type: "deleteProblem", problem: p })}>
                                <Trash2 /> Delete problem
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                      {open && (
                        <TableRow className="bg-muted/20 hover:bg-muted/20">
                          <TableCell colSpan={6} className="px-5 py-2">
                            <Journal problem={p}/>
                            <AttemptList
                              id={`attempts-${p.id}`}
                              problem={p}
                              onEdit={(attempt) => dialog.open({ type: "attempt", problem: p, attempt })}
                              onDelete={(attempt) => dialog.open({ type: "deleteAttempt", problem: p, attempt })}
                              onAdd={() => dialog.open({ type: "attempt", problem: p })}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </>
      )}

      <LogProblemDialog open={dialog.isOpen("log")} onOpenChange={(o) => !o && dialog.close()} today={today} problems={serverProblems} />
      <ProblemDetailsDialog
        open={dialog.isOpen("details")}
        onOpenChange={(o) => !o && dialog.close()}
        problem={target?.type === "details" ? target.problem : undefined}
        problems={serverProblems}
      />
      <AttemptDialog
        open={dialog.isOpen("attempt")}
        onOpenChange={(o) => !o && dialog.close()}
        problem={target?.type === "attempt" ? target.problem : undefined}
        attempt={target?.type === "attempt" ? target.attempt : undefined}
        today={today}
      />
      <ConfirmDialog
        open={dialog.isOpen("deleteProblem")}
        onOpenChange={(o) => !o && dialog.close()}
        title="Delete problem?"
        description={
          target?.type === "deleteProblem" ? (
            <>
              &ldquo;{target.problem.title}&rdquo; and its {target.problem.attempts.length} {target.problem.attempts.length === 1 ? "attempt" : "attempts"} will be
              removed. This can&apos;t be undone.
            </>
          ) : null
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (target?.type !== "deleteProblem") return;
          const id = target.problem.id;
          run({ type: "remove", id }, () => deleteProblemAction(id), "Couldn't delete the problem.");
        }}
      />
      <ConfirmDialog
        open={dialog.isOpen("deleteAttempt")}
        onOpenChange={(o) => !o && dialog.close()}
        title="Delete attempt?"
        description={target?.type === "deleteAttempt" ? <>The attempt on {formatShortDate(target.attempt.date)} will be removed. This can&apos;t be undone.</> : null}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (target?.type !== "deleteAttempt") return;
          const id = target.attempt.id;
          run({ type: "removeAttempt", id }, () => deleteAttemptAction(id), "Couldn't delete the attempt.");
        }}
      />
    </SectionCard>
  );
}

function AttemptList({ id, problem, onEdit, onDelete, onAdd }: { id: string; problem: UserProblem; onEdit: (a: AttemptEntry) => void; onDelete: (a: AttemptEntry) => void; onAdd: () => void }) {
  const onlyOne = problem.attempts.length <= 1;
  return (
    <div id={id} className="grid gap-1">
      <ul className="divide-y rounded-md border bg-background/40">
        {problem.attempts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-3 py-1.5 text-xs">
            <span className="w-16 text-muted-foreground">{formatShortDate(a.date)}</span>
            <span className={cn("flex-1 font-medium", outcomeClass[a.outcome])}>{a.outcome}
              {a.repository && <span className="block text-muted-foreground">GitHub solution</span>}
              {a.submission && <span className="block text-muted-foreground">{sourceName(a.submission.origin)} · #{a.submission.externalId} · {a.submission.accepted?"Accepted":"Rejected"}</span>}
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">{(a.repository && !a.timeMinutes) || a.submission?.minutesKnown===false?"—":formatMinutes(a.timeMinutes)}</span>
            <Button variant="ghost" size="icon-xs" aria-label={`Edit attempt on ${formatShortDate(a.date)}`} onClick={() => onEdit(a)}>
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Delete attempt on ${formatShortDate(a.date)}`}
              title={onlyOne ? "A problem keeps at least one attempt; delete the problem instead." : undefined}
              disabled={onlyOne}
              onClick={() => onDelete(a)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="xs" className="w-fit" onClick={onAdd}>
        <Plus /> Add attempt
      </Button>
    </div>
  );
}
