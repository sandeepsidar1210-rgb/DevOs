"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import type { ActionResult } from "@/lib/action-result";
import { fieldErrors } from "@/lib/validation/zod";
import type { ActivityCategoryKey } from "@/features/dashboard/lib/metrics";
import { logActivityAction, updateActivityAction } from "../actions";
import { ACTIVITY_CATEGORIES, ACTIVITY_CATEGORY_LABELS, ACTIVITY_LIMITS, activityInputSchema, durationToMinutes, splitMinutes } from "../lib/activity";
import type { ActivityEntry, ProjectOption } from "../types";

/** Radix Select can't use "" as a value, so "no project" has its own. */
const NO_PROJECT = "none";

interface ActivityFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing; absent when logging. */
  entry?: ActivityEntry;
  /** Default day for a new entry. */
  defaultDate: string;
  /** Today in the user's time zone (latest allowed date). */
  today: string;
  /** First day the dashboard shows (older entries are saved but not listed there). */
  windowStart: string;
  projects: ProjectOption[];
}

/** Log or edit time. Radix unmounts the content when closed, so each opening starts fresh. */
export function ActivityFormDialog({ open, onOpenChange, entry, ...rest }: ActivityFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{entry ? "Edit time" : "Log time"}</DialogTitle>
          <DialogDescription>{entry ? "Change this entry." : "Record time you spent coding, solving problems or learning."}</DialogDescription>
        </DialogHeader>
        <ActivityForm key={entry?.id ?? "new"} entry={entry} {...rest} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface FormValues {
  date: string;
  category: ActivityCategoryKey;
  hours: string;
  minutes: string;
  projectId: string;
  note: string;
}

type FormProps = Omit<ActivityFormDialogProps, "open" | "onOpenChange"> & { onDone: () => void };

function ActivityForm({ entry, defaultDate, today, windowStart, projects, onDone }: FormProps) {
  const initialDuration = entry ? splitMinutes(entry.minutes) : null;
  // An entry linked to a project that's no longer offered (shouldn't happen) falls back to "none".
  const linked = entry?.project && projects.some((p) => p.id === entry.project!.id) ? entry.project.id : NO_PROJECT;
  const [values, setValues] = useState<FormValues>({
    date: entry?.date ?? defaultDate,
    category: entry?.category ?? "projects",
    hours: initialDuration ? String(initialDuration.hours) : "",
    minutes: initialDuration ? String(initialDuration.minutes) : "",
    projectId: linked,
    note: entry?.note ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    // Hours and minutes share one error (the total).
    const errorKey = key === "hours" ? "minutes" : key;
    setErrors((e) => ({ ...e, [errorKey]: "" }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = {
      date: values.date,
      category: values.category,
      minutes: durationToMinutes(values.hours, values.minutes),
      note: values.note,
      projectId: values.projectId === NO_PROJECT ? null : values.projectId,
    };
    const check = activityInputSchema.safeParse(payload);
    if (!check.success) return setErrors(fieldErrors(check.error));
    if (payload.date > today) return setErrors({ date: "Pick today or an earlier day." });
    setFormError(null);
    startTransition(async () => {
      const result: ActionResult = entry ? await updateActivityAction(entry.id, payload) : await logActivityAction(payload);
      if (result.ok) return onDone();
      if (result.fieldErrors) setErrors(result.fieldErrors);
      // Show the message unless it's already shown next to a field.
      const shownInline = Object.values(result.fieldErrors ?? {}).includes(result.message ?? "");
      const message = result.message && !shownInline ? result.message : result.fieldErrors ? null : "Couldn't save the entry.";
      if (message) setFormError(message);
    });
  }

  const olderThanWindow = values.date !== "" && values.date < windowStart;
  const dateHint = olderThanWindow ? "Older than 14 days: it's saved and counts toward your history, but the dashboard only lists the last 14 days." : undefined;
  const durationError = errors.minutes || undefined;

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="activity-date" label="Date" error={errors.date || undefined} hint={dateHint}>
          <Input
            {...fieldA11y("activity-date", errors.date || undefined, dateHint)}
            type="date"
            min={ACTIVITY_LIMITS.earliestDate}
            max={today}
            value={values.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </FormField>
        <FormField id="activity-category" label="Category" error={errors.category || undefined}>
          <Select value={values.category} onValueChange={(v) => set("category", v as ActivityCategoryKey)}>
            <SelectTrigger {...fieldA11y("activity-category", errors.category || undefined)} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTIVITY_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {ACTIVITY_CATEGORY_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <fieldset className="grid gap-1.5" aria-describedby={durationError ? "activity-duration-error" : undefined}>
        <legend className="mb-1.5 text-xs text-muted-foreground">Duration</legend>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <Input
              id="activity-hours"
              aria-label="Hours"
              aria-invalid={durationError ? true : undefined}
              type="number"
              inputMode="numeric"
              min={0}
              max={24}
              placeholder="0"
              value={values.hours}
              onChange={(e) => set("hours", e.target.value)}
              className="font-mono tabular-nums"
              autoFocus
            />
            <span className="text-xs text-muted-foreground">h</span>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="activity-minutes"
              aria-label="Minutes"
              aria-invalid={durationError ? true : undefined}
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              placeholder="0"
              value={values.minutes}
              onChange={(e) => set("minutes", e.target.value)}
              className="font-mono tabular-nums"
            />
            <span className="text-xs text-muted-foreground">m</span>
          </div>
        </div>
        {durationError && (
          <p id="activity-duration-error" role="alert" className="text-xs text-destructive">
            {durationError}
          </p>
        )}
      </fieldset>

      <FormField id="activity-project" label="Project (optional)" error={errors.projectId || undefined}>
        <Select value={values.projectId} onValueChange={(v) => set("projectId", v)}>
          <SelectTrigger {...fieldA11y("activity-project", errors.projectId || undefined)} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_PROJECT}>No project</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        id="activity-note"
        label="Note (optional)"
        error={errors.note || undefined}
        hint={`${values.note.trim().length} / ${ACTIVITY_LIMITS.noteMax}`}
      >
        <Textarea
          {...fieldA11y("activity-note", errors.note || undefined, "counter")}
          value={values.note}
          onChange={(e) => set("note", e.target.value)}
          maxLength={ACTIVITY_LIMITS.noteMax + 20}
          rows={2}
          placeholder="e.g. Wired up the auth API"
        />
      </FormField>

      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />

      <DialogFooter className="pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {entry ? "Save changes" : "Log time"}
        </Button>
      </DialogFooter>
    </form>
  );
}
