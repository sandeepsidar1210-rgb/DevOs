"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { useDialogState } from "@/hooks/use-dialog-state";
import { formatMinutes, formatShortDate } from "@/lib/format";
import { CodingActivityChart } from "@/features/dashboard/components/coding-activity-chart";
import type { ActivityDay } from "@/features/dashboard/types";
import { deleteActivityAction } from "../actions";
import { ACTIVITY_CATEGORY_LABELS } from "../lib/activity";
import type { ActivityEntry, ProjectOption } from "../types";
import { ActivityDayLog } from "./activity-day-log";
import { ActivityFormDialog } from "./activity-form-dialog";

interface CodingActivityProps {
  /** Per-day totals for the chart (the last 14 days). */
  days: ActivityDay[];
  /** The entries behind those totals, newest day first. */
  entries: ActivityEntry[];
  projects: ProjectOption[];
  /** Today in the user's time zone. */
  today: string;
}

type DialogTarget = { type: "create" } | { type: "edit"; entry: ActivityEntry } | { type: "delete"; entry: ActivityEntry };

/**
 * The dashboard's coding-activity card (M5 checkpoint 5c): the chart, a
 * "Log time" button, and the selected day's entries with edit/delete.
 * The day list covers the chart's 14-day window; time can be logged for any
 * earlier day too, it just isn't listed here (05c-plan, decision 5).
 * Every change is a Server Action followed by a server refresh; deletes
 * disappear immediately (optimistic).
 */
export function CodingActivity({ days, entries: serverEntries, projects, today }: CodingActivityProps) {
  const windowStart = days[0]?.date ?? today;
  const [selected, setSelected] = useState(today);
  const [entries, removeOptimistic] = useOptimistic(serverEntries, (list: ActivityEntry[], id: string) => list.filter((e) => e.id !== id));
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;

  // "today" can move on while the page stays open (or the data refreshes): keep the selection in the window.
  const day = selected < windowStart || selected > today ? today : selected;
  // The query returns newest day first and logging order within a day, so filtering keeps that order.
  const dayEntries = entries.filter((e) => e.date === day);

  function selectDate(date: string) {
    if (date >= windowStart && date <= today) setSelected(date);
  }

  function remove(entry: ActivityEntry) {
    setError(null);
    startTransition(async () => {
      removeOptimistic(entry.id);
      const result = await deleteActivityAction(entry.id);
      if (!result.ok) setError(result.message ?? "Couldn't delete the entry.");
    });
  }

  return (
    <CodingActivityChart
      data={days}
      onSelectDate={selectDate}
      actions={
        <Button variant="outline" size="xs" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Log time
        </Button>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mt-3" />
      <ActivityDayLog
        date={day}
        today={today}
        windowStart={windowStart}
        entries={dayEntries}
        onDateChange={selectDate}
        onEdit={(entry) => dialog.open({ type: "edit", entry })}
        onDelete={(entry) => dialog.open({ type: "delete", entry })}
      />

      <ActivityFormDialog
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        entry={target?.type === "edit" ? target.entry : undefined}
        defaultDate={day}
        today={today}
        windowStart={windowStart}
        projects={projects}
      />
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete time entry?"
        description={
          target?.type === "delete" ? (
            <>
              {formatMinutes(target.entry.minutes)} of {ACTIVITY_CATEGORY_LABELS[target.entry.category]} on {formatShortDate(target.entry.date)} will be removed. This can&apos;t be undone.
            </>
          ) : null
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (target?.type === "delete") remove(target.entry);
        }}
      />
    </CodingActivityChart>
  );
}
