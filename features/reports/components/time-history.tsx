"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionCard } from "@/components/shared/section-card";
import { useDialogState } from "@/hooks/use-dialog-state";
import { addDays } from "@/lib/dates";
import { formatMinutes, formatShortDate, formatWeekday } from "@/lib/format";
import { deleteActivityAction } from "@/features/activity/actions";
import { ActivityFormDialog } from "@/features/activity/components/activity-form-dialog";
import { ACTIVITY_CATEGORY_LABELS } from "@/features/activity/lib/activity";
import type { ActivityEntry, ProjectOption } from "@/features/activity/types";
import { addMonths } from "../lib/aggregate";

interface TimeHistoryProps {
  /** First day of the month shown. */
  month: string;
  today: string;
  /** That month's entries, newest day first. */
  entries: ActivityEntry[];
  projects: ProjectOption[];
}

type DialogTarget = { type: "edit"; entry: ActivityEntry } | { type: "delete"; entry: ActivityEntry };

const monthName = (key: string) => new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));

/** Every logged time entry, a month at a time (the dashboard lists only the last 14 days). */
export function TimeHistory({ month, today, entries, projects }: TimeHistoryProps) {
  const dialog = useDialogState<DialogTarget>();
  const target = dialog.target;
  const [error, setError] = useState<string | null>(null);
  const days = [...new Set(entries.map((e) => e.date))];
  const total = entries.reduce((sum, e) => sum + e.minutes, 0);
  const next = addMonths(month, 1);
  const href = (key: string) => `/reports?month=${key.slice(0, 7)}`;

  return (
    <SectionCard
      title="Time history"
      description={`${monthName(month)} · ${formatMinutes(total)} logged`}
      action={
        <nav aria-label="Choose month" className="flex gap-0.5">
          <Button asChild variant="ghost" size="icon-xs">
            <Link href={href(addMonths(month, -1))} scroll={false} aria-label="Previous month">
              <ChevronLeft />
            </Link>
          </Button>
          {next <= today ? (
            <Button asChild variant="ghost" size="icon-xs">
              <Link href={href(next)} scroll={false} aria-label="Next month">
                <ChevronRight />
              </Link>
            </Button>
          ) : (
            <Button variant="ghost" size="icon-xs" disabled aria-label="Next month">
              <ChevronRight />
            </Button>
          )}
        </nav>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-3" />
      {days.length === 0 ? (
        <EmptyState icon={Clock} title="No time logged this month" className="py-5" />
      ) : (
        <div className="max-h-[32rem] space-y-4 overflow-y-auto">
          {days.map((date) => (
            <section key={date} aria-label={`Time logged on ${formatShortDate(date)}`}>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                {formatWeekday(date)}, {formatShortDate(date)}
              </h3>
              <ul>
                {entries
                  .filter((e) => e.date === date)
                  .map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-1 text-sm">
                      <span className="w-16 shrink-0 font-mono tabular-nums">{formatMinutes(e.minutes)}</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {ACTIVITY_CATEGORY_LABELS[e.category]}
                        {e.project && ` · ${e.project.name}`}
                        {e.note && ` · ${e.note}`}
                      </span>
                      {e.editable && (
                        <>
                          <Button variant="ghost" size="icon-xs" aria-label={`Edit ${formatMinutes(e.minutes)} on ${formatShortDate(date)}`} onClick={() => dialog.open({ type: "edit", entry: e })}>
                            <Pencil />
                          </Button>
                          <Button variant="ghost" size="icon-xs" aria-label={`Delete ${formatMinutes(e.minutes)} on ${formatShortDate(date)}`} onClick={() => dialog.open({ type: "delete", entry: e })}>
                            <Trash2 />
                          </Button>
                        </>
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ActivityFormDialog
        open={dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        entry={target?.entry}
        defaultDate={today}
        today={today}
        windowStart={addDays(today, -13)}
        projects={projects}
      />
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete time entry?"
        description={target ? `${formatMinutes(target.entry.minutes)} on ${formatShortDate(target.entry.date)} will be removed. This can't be undone.` : null}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!target) return;
          const result = await deleteActivityAction(target.entry.id);
          if (!result.ok) setError(result.message ?? "Couldn't delete the entry.");
        }}
      />
    </SectionCard>
  );
}
