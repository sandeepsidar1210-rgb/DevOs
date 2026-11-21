"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ListTodo } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { toggleGoalAction } from "../actions";
import type { DailyGoal, GoalCategory } from "../types";

const categoryClass: Record<GoalCategory, string> = {
  DSA: "text-chart-2 bg-chart-2/10",
  Project: "text-chart-1 bg-chart-1/10",
  Learning: "text-chart-3 bg-chart-3/10",
  Career: "text-chart-4 bg-chart-4/10",
};

/** Today's goals. Ticking one is saved to the database (optimistically shown first). */
export function TodaysGoals({ goals: serverGoals }: { goals: DailyGoal[] }) {
  const [goals, toggleOptimistic] = useOptimistic(serverGoals, (list: DailyGoal[], id: string) =>
    list.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g)),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = goals.filter((g) => g.completed).length;

  function toggle(id: string) {
    startTransition(async () => {
      toggleOptimistic(id);
      const result = await toggleGoalAction(id);
      if (!result.ok) setError(result.message ?? "Couldn't update the goal.");
    });
  }

  return (
    <SectionCard
      title="Today's goals"
      description={
        goals.length > 0 ? (
          <span className="font-mono tabular-nums">
            {done} of {goals.length} done
          </span>
        ) : undefined
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-3" />
      {goals.length === 0 ? (
        <EmptyState icon={ListTodo} title="No goals for today" description="Planning daily goals arrives in Milestone 5." className="py-6" />
      ) : (
        <>
          <ProgressBar value={(done / goals.length) * 100} label="Goals completed today" tone="success" className="mb-4" />
          <ul className="-mx-2 space-y-0.5">
            {goals.map((goal) => {
              const inputId = `goal-${goal.id}`;
              return (
                <li key={goal.id}>
                  <label
                    htmlFor={inputId}
                    className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/60"
                  >
                    <Checkbox id={inputId} checked={goal.completed} onCheckedChange={() => toggle(goal.id)} />
                    <span
                      className={cn(
                        "flex-1 text-sm transition-colors",
                        goal.completed && "text-subtle-foreground line-through decoration-subtle-foreground/60",
                      )}
                    >
                      {goal.title}
                    </span>
                    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", categoryClass[goal.category])}>{goal.category}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionCard>
  );
}
