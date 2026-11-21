"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SectionCard } from "@/components/shared/section-card";
import { ProgressBar } from "@/components/shared/progress-bar";
import { cn } from "@/lib/utils";
import type { DailyGoal, GoalCategory } from "../types";

const categoryClass: Record<GoalCategory, string> = {
  DSA: "text-chart-2 bg-chart-2/10",
  Project: "text-chart-1 bg-chart-1/10",
  Learning: "text-chart-3 bg-chart-3/10",
  Career: "text-chart-4 bg-chart-4/10",
};

/**
 * Checkable goals. State is local for now (resets on reload);
 * Milestone 5 persists it with a Server Action.
 */
export function TodaysGoals({ initialGoals }: { initialGoals: DailyGoal[] }) {
  const [goals, setGoals] = useState(initialGoals);
  const done = goals.filter((g) => g.completed).length;

  function toggle(id: string, completed: boolean) {
    setGoals((prev) => prev.map((g) => (g.id === id ? { ...g, completed } : g)));
  }

  return (
    <SectionCard
      title="Today's goals"
      description={
        <span className="font-mono tabular-nums">
          {done} of {goals.length} done
        </span>
      }
    >
      <ProgressBar value={(done / Math.max(goals.length, 1)) * 100} label="Goals completed today" tone="success" className="mb-4" />
      <ul className="-mx-2 space-y-0.5">
        {goals.map((goal) => {
          const inputId = `goal-${goal.id}`;
          return (
            <li key={goal.id}>
              <label
                htmlFor={inputId}
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/60"
              >
                <Checkbox id={inputId} checked={goal.completed} onCheckedChange={(v) => toggle(goal.id, v === true)} />
                <span
                  className={cn(
                    "flex-1 text-sm transition-colors",
                    goal.completed && "text-subtle-foreground line-through decoration-subtle-foreground/60",
                  )}
                >
                  {goal.title}
                </span>
                <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", categoryClass[goal.category])}>
                  {goal.category}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
