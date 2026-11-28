"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import type { ActionResult } from "@/lib/action-result";
import { fieldErrors } from "@/lib/validation/zod";
import type { DailyGoal, GoalCategory } from "@/features/dashboard/types";
import { GOAL_CATEGORIES, GOAL_TITLE_MAX, goalUpdateSchema } from "../lib/goals";

export interface GoalFormValues {
  title: string;
  category: GoalCategory;
}

interface GoalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing; absent when adding. */
  goal?: DailyGoal;
  /** e.g. "today" or "Wed, Nov 25", for the description. */
  dayName: string;
  /** Calls a Server Action, which validates again. */
  onSave: (values: GoalFormValues) => Promise<ActionResult>;
}

/** Add/edit a goal. Radix unmounts the content when closed, so each opening starts fresh. */
export function GoalFormDialog({ open, onOpenChange, goal, dayName, onSave }: GoalFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{goal ? "Edit goal" : "Add goal"}</DialogTitle>
          <DialogDescription>{goal ? "Change the goal or its category." : `Plan something to get done ${dayName}.`}</DialogDescription>
        </DialogHeader>
        <GoalForm goal={goal} onSave={onSave} onCancel={() => onOpenChange(false)} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface GoalFormProps {
  goal?: DailyGoal;
  onSave: (values: GoalFormValues) => Promise<ActionResult>;
  onSaved: () => void;
  onCancel: () => void;
}

function GoalForm({ goal, onSave, onSaved, onCancel }: GoalFormProps) {
  const [values, setValues] = useState<GoalFormValues>({ title: goal?.title ?? "", category: goal?.category ?? "DSA" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof GoalFormValues>(key: K, value: GoalFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const check = goalUpdateSchema.safeParse(values);
    if (!check.success) return setErrors(fieldErrors(check.error));
    setFormError(null);
    startTransition(async () => {
      const result = await onSave(check.data);
      if (result.ok) return onSaved();
      if (result.fieldErrors) setErrors(result.fieldErrors);
      // A field error the form doesn't show (e.g. the day) still needs to be visible.
      const shown = result.fieldErrors?.title || result.fieldErrors?.category;
      const message = result.message ?? (shown ? null : Object.values(result.fieldErrors ?? {})[0]);
      if (message) setFormError(message);
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <FormField id="goal-title" label="Goal" error={errors.title || undefined}>
        <Input
          {...fieldA11y("goal-title", errors.title || undefined)}
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          maxLength={GOAL_TITLE_MAX + 20}
          autoFocus
          placeholder="e.g. Solve 3 graph problems"
        />
      </FormField>

      <FormField id="goal-category" label="Category" error={errors.category || undefined}>
        <Select value={values.category} onValueChange={(v) => set("category", v as GoalCategory)}>
          <SelectTrigger {...fieldA11y("goal-category", errors.category || undefined)} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GOAL_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />

      <DialogFooter className="pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {goal ? "Save changes" : "Add goal"}
        </Button>
      </DialogFooter>
    </form>
  );
}
