"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CornerDownRight, ListTodo, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { useDialogState } from "@/hooks/use-dialog-state";
import type { ActionResult } from "@/lib/action-result";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { DailyGoal, GoalCategory } from "@/features/dashboard/types";
import { carryOverGoalsAction, createGoalAction, deleteGoalAction, reorderGoalsAction, setGoalCompletedAction, updateGoalAction } from "../actions";
import { dayLabel, isPlannableDate, moveItem } from "../lib/goals";
import { GoalFormDialog, type GoalFormValues } from "./goal-form-dialog";

const categoryClass: Record<GoalCategory, string> = {
  DSA: "text-chart-2 bg-chart-2/10",
  Project: "text-chart-1 bg-chart-1/10",
  Learning: "text-chart-3 bg-chart-3/10",
  Career: "text-chart-4 bg-chart-4/10",
};

interface GoalPlannerProps {
  /** The day shown (YYYY-MM-DD). */
  date: string;
  /** Today in the user's time zone. */
  today: string;
  goals: DailyGoal[];
  /** How many unfinished goals from the day before carry-over would copy. */
  carryOverCount: number;
}

type Optimistic = { type: "complete"; id: string; completed: boolean } | { type: "remove"; id: string } | { type: "order"; ids: string[] };

function applyOptimistic(goals: DailyGoal[], op: Optimistic): DailyGoal[] {
  switch (op.type) {
    case "complete":
      return goals.map((g) => (g.id === op.id ? { ...g, completed: op.completed } : g));
    case "remove":
      return goals.filter((g) => g.id !== op.id);
    case "order": {
      const byId = new Map(goals.map((g) => [g.id, g]));
      return op.ids.flatMap((id) => byId.get(id) ?? []);
    }
  }
}

const isRelative = (label: string) => label === "Today" || label === "Yesterday" || label === "Tomorrow";
/** "Yesterday" → "yesterday"; "Wed, Nov 25" stays as is. */
const relativeName = (label: string) => (isRelative(label) ? label.toLowerCase() : label);

type DialogTarget = { type: "create" } | { type: "edit"; goal: DailyGoal } | { type: "delete"; goal: DailyGoal };

/**
 * Daily goal planner on the dashboard: browse days, add/edit/delete,
 * tick, reorder (keyboard- and touch-friendly menu items) and carry over
 * yesterday's unfinished goals. The day lives in the URL (`?day=`), so
 * reloads and the back button keep it. Every change is a Server Action;
 * ticks, deletes and reorders show immediately (optimistic).
 */
export function GoalPlanner({ date, today, goals: serverGoals, carryOverCount }: GoalPlannerProps) {
  const [goals, addOptimistic] = useOptimistic(serverGoals, applyOptimistic);
  const [, startTransition] = useTransition();
  const [carrying, startCarry] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;

  const label = dayLabel(date, today);
  const dayName = isRelative(label) ? label.toLowerCase() : `on ${label}`;
  const previousLabel = dayLabel(addDays(date, -1), today);
  const done = goals.filter((g) => g.completed).length;

  function run(op: Optimistic | null, action: () => Promise<ActionResult>, fallback: string) {
    setError(null);
    startTransition(async () => {
      if (op) addOptimistic(op);
      const result = await action();
      if (!result.ok) setError(result.message ?? fallback);
    });
  }

  function move(index: number, direction: -1 | 1) {
    const ids = moveItem(
      goals.map((g) => g.id),
      index,
      direction,
    );
    run({ type: "order", ids }, () => reorderGoalsAction({ date, ids }), "Couldn't reorder the goals.");
  }

  function carryOver() {
    setError(null);
    startCarry(async () => {
      const result = await carryOverGoalsAction({ date });
      if (!result.ok) setError(result.message ?? Object.values(result.fieldErrors ?? {})[0] ?? "Couldn't carry over the goals.");
    });
  }

  function save(values: GoalFormValues): Promise<ActionResult> {
    return target?.type === "edit" ? updateGoalAction(target.goal.id, values) : createGoalAction({ ...values, date });
  }

  return (
    <SectionCard
      title={label === "Today" ? "Today's goals" : `Goals · ${label}`}
      description={
        goals.length > 0 ? (
          <span className="font-mono tabular-nums">
            {done} of {goals.length} done
          </span>
        ) : undefined
      }
      action={<DayNav date={date} today={today} />}
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-3" />

      {goals.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title={`No goals ${dayName}`}
          description={carryOverCount > 0 ? "Start fresh, or bring over what's unfinished." : "Plan a few things you want to get done."}
          className="py-6"
        />
      ) : (
        <>
          <ProgressBar value={(done / goals.length) * 100} label={`Goals completed ${dayName}`} tone="success" className="mb-4" />
          <ul className="-mx-2 space-y-0.5">
            {goals.map((goal, index) => {
              const inputId = `goal-${goal.id}`;
              return (
                <li key={goal.id} className="flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/60">
                  <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-2">
                    <Checkbox
                      id={inputId}
                      checked={goal.completed}
                      onCheckedChange={(checked) => {
                        const completed = checked === true;
                        run({ type: "complete", id: goal.id, completed }, () => setGoalCompletedAction(goal.id, completed), "Couldn't update the goal.");
                      }}
                    />
                    <span
                      className={cn(
                        "min-w-0 flex-1 text-sm break-words transition-colors",
                        goal.completed && "text-subtle-foreground line-through decoration-subtle-foreground/60",
                      )}
                    >
                      {goal.title}
                    </span>
                    <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium", categoryClass[goal.category])}>{goal.category}</span>
                  </label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label={`Actions for "${goal.title}"`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => dialog.open({ type: "edit", goal })}>
                        <Pencil /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={index === 0} onSelect={() => move(index, -1)}>
                        <ArrowUp /> Move up
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={index === goals.length - 1} onSelect={() => move(index, 1)}>
                        <ArrowDown /> Move down
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => dialog.open({ type: "delete", goal })}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Add goal
        </Button>
        {carryOverCount > 0 && (
          <Button variant="ghost" size="sm" onClick={carryOver} disabled={carrying}>
            {carrying ? <Loader2 className="animate-spin" /> : <CornerDownRight />}
            Carry over {carryOverCount} unfinished from {relativeName(previousLabel)}
          </Button>
        )}
      </div>

      <GoalFormDialog
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        goal={target?.type === "edit" ? target.goal : undefined}
        dayName={dayName}
        onSave={save}
      />
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete goal?"
        description={target?.type === "delete" ? <>&ldquo;{target.goal.title}&rdquo; will be removed. This can&apos;t be undone.</> : null}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (target?.type !== "delete") return;
          const id = target.goal.id;
          run({ type: "remove", id }, () => deleteGoalAction(id), "Couldn't delete the goal.");
        }}
      />
    </SectionCard>
  );
}

/** Previous / next day links, plus a jump back to today. Days outside the planning window are disabled. */
function DayNav({ date, today }: { date: string; today: string }) {
  const pathname = usePathname();
  const href = (day: string) => (day === today ? pathname : `${pathname}?day=${day}`);
  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  const navButton = (day: string, labelText: string, Icon: typeof ChevronLeft) =>
    isPlannableDate(day, today) ? (
      <Button asChild variant="ghost" size="icon-xs">
        <Link href={href(day)} scroll={false} aria-label={`${labelText}: ${dayLabel(day, today)}`}>
          <Icon />
        </Link>
      </Button>
    ) : (
      <Button variant="ghost" size="icon-xs" disabled aria-label={labelText}>
        <Icon />
      </Button>
    );

  return (
    <nav aria-label="Choose day" className="flex items-center gap-0.5">
      {navButton(prev, "Previous day", ChevronLeft)}
      {date !== today && (
        <Button asChild variant="ghost" size="xs">
          <Link href={href(today)} scroll={false}>
            Today
          </Link>
        </Button>
      )}
      {navButton(next, "Next day", ChevronRight)}
    </nav>
  );
}
