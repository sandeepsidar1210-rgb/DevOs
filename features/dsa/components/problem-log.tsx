"use client";

import { useMemo, useState } from "react";
import { RotateCcw, SearchX } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchInput } from "@/components/shared/search-input";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { formatMinutes, formatShortDate } from "@/lib/format";
import { filterProblems } from "../lib/stats";
import type { ProblemFilters, ProblemLog as Problem } from "../types";
import { DifficultyBadge } from "./difficulty-badge";

const difficultyOptions = [
  { value: "All", label: "All" },
  { value: "Easy", label: "Easy" },
  { value: "Medium", label: "Medium" },
  { value: "Hard", label: "Hard" },
] as const;

const statusOptions = [
  { value: "All", label: "All" },
  { value: "Revisit", label: "To revisit" },
] as const;

const initialFilters: ProblemFilters = { query: "", difficulty: "All", status: "All" };

/**
 * Filtering happens in the browser: the full list is small and already on
 * the page, so there's no need for a round-trip per keystroke. When lists
 * grow we'll move filters into `searchParams` and filter in the DB.
 */
export function ProblemLog({ problems }: { problems: Problem[] }) {
  const [filters, setFilters] = useState(initialFilters);
  const visible = useMemo(() => filterProblems(problems, filters), [problems, filters]);
  const isFiltered = filters.query !== "" || filters.difficulty !== "All" || filters.status !== "All";

  return (
    <SectionCard
      title="Problem log"
      description={`${visible.length} of ${problems.length} problems`}
      contentClassName="px-0"
    >
      <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row sm:items-center">
        <SearchInput
          label="Search problems"
          placeholder="Search title or topic…"
          value={filters.query}
          onChange={(query) => setFilters((f) => ({ ...f, query }))}
          className="sm:w-64"
        />
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <SegmentedControl
            size="md"
            label="Filter by difficulty"
            options={difficultyOptions}
            value={filters.difficulty}
            onChange={(difficulty) => setFilters((f) => ({ ...f, difficulty }))}
          />
          <SegmentedControl
            size="md"
            label="Filter by status"
            options={statusOptions}
            value={filters.status}
            onChange={(status) => setFilters((f) => ({ ...f, status }))}
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No problems match"
          description="Try a different search or clear the filters."
          action={
            isFiltered && (
              <button
                type="button"
                onClick={() => setFilters(initialFilters)}
                className="text-sm text-primary underline-offset-4 hover:underline"
              >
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
              <TableHead className="hidden text-right sm:table-cell">Time</TableHead>
              <TableHead className="pr-5 text-right">Solved</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="pl-5 whitespace-normal">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium">{p.title}</span>
                    {p.status === "Revisit" && (
                      <RotateCcw className="size-3 shrink-0 text-warning" aria-label="Marked to revisit" />
                    )}
                  </div>
                  <span className="text-xs text-subtle-foreground">{p.platform}</span>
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
                  {formatMinutes(p.timeMinutes)}
                </TableCell>
                <TableCell className="pr-5 text-right text-xs whitespace-nowrap text-muted-foreground">
                  {formatShortDate(p.solvedAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
