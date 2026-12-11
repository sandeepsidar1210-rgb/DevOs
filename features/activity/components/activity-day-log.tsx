"use client";

import { ChevronLeft, ChevronRight, Clock, GitBranch, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { addDays } from "@/lib/dates";
import { formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityCategoryKey } from "@/features/dashboard/lib/metrics";
import { dayLabel } from "@/features/goals/lib/goals";
import { ACTIVITY_CATEGORY_LABELS, remainingMinutes } from "../lib/activity";
import type { ActivityEntry } from "../types";

/** Same colours as the coding-activity chart. */
const categoryDot: Record<ActivityCategoryKey, string> = {
  projects: "bg-chart-1",
  dsa: "bg-chart-2",
  learning: "bg-chart-3",
};

interface ActivityDayLogProps {
  /** The day shown (YYYY-MM-DD), within [windowStart, today]. */
  date: string;
  today: string;
  windowStart: string;
  /** This day's entries, in logging order. */
  entries: ActivityEntry[];
  onDateChange: (date: string) => void;
  onEdit: (entry: ActivityEntry) => void;
  onDelete: (entry: ActivityEntry) => void;
}

/**
 * The selected day's time entries under the coding-activity chart, with
 * edit/delete for manual entries. Days are browsed within the chart's
 * 14-day window (older entries aren't listed here; see 05c-plan decision 5).
 */
export function ActivityDayLog({ date, today, windowStart, entries, onDateChange, onEdit, onDelete }: ActivityDayLogProps) {
  const label = dayLabel(date, today);
  const usage = { entries: entries.length, minutes: entries.reduce((sum, e) => sum + e.minutes, 0) };
  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  return (
    <section aria-label={`Time logged ${label}`} className="mt-5 border-t pt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-medium">{label}</h3>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono text-foreground tabular-nums">{formatMinutes(usage.minutes)}</span> logged
            {usage.entries > 0 && (
              <>
                {" "}
                · <span className="font-mono tabular-nums">{formatMinutes(remainingMinutes(usage))}</span> left
              </>
            )}
          </p>
        </div>
        <nav aria-label="Choose day" className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon-xs" disabled={prev < windowStart} onClick={() => onDateChange(prev)} aria-label={`Previous day: ${dayLabel(prev, today)}`}>
            <ChevronLeft />
          </Button>
          {date !== today && (
            <Button variant="ghost" size="xs" onClick={() => onDateChange(today)}>
              Today
            </Button>
          )}
          <Button variant="ghost" size="icon-xs" disabled={next > today} onClick={() => onDateChange(next)} aria-label={`Next day: ${dayLabel(next, today)}`}>
            <ChevronRight />
          </Button>
        </nav>
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={Clock} title={`No time logged ${label === "Today" || label === "Yesterday" ? label.toLowerCase() : `on ${label}`}`} className="py-5" />
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-start gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent/60">
              <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-[2px]", categoryDot[entry.category])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-mono font-medium tabular-nums">{formatMinutes(entry.minutes)}</span>
                  <span className="text-muted-foreground">{ACTIVITY_CATEGORY_LABELS[entry.category]}</span>
                  {entry.project && <span className="truncate text-xs text-subtle-foreground">· {entry.project.name}</span>}
                </p>
                {entry.note && <p className="mt-0.5 text-xs break-words whitespace-pre-line text-muted-foreground">{entry.note}</p>}
              </div>
              {entry.editable ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${formatMinutes(entry.minutes)} of ${ACTIVITY_CATEGORY_LABELS[entry.category]}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => onEdit(entry)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => onDelete(entry)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <span className="flex shrink-0 items-center gap-1 text-[10px] text-subtle-foreground" title="Synced from GitHub (read-only)">
                  <GitBranch className="size-3" aria-hidden /> GitHub
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
