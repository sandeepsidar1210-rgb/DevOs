"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { CheckCircle2, Clock, Code2, ListChecks, type LucideIcon } from "lucide-react";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { StatCard } from "@/components/shared/stat-card";
import { formatMinutes, formatShortDate } from "@/lib/format";
import { completionRate, formatChange, percentChange } from "../lib/compare";
import type { ReportGranularity, ReportPeriod, ReportsData } from "../types";

const granularityOptions = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
] as const;

const chartConfig = {
  hours: { label: "Coding hours", color: "var(--chart-1)" },
  problemsSolved: { label: "Problems", color: "var(--chart-2)" },
} satisfies ChartConfig;

function periodLabel(start: string, granularity: ReportGranularity): string {
  if (granularity === "weekly") return formatShortDate(start);
  return new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${start}T00:00:00Z`));
}

export function ReportsView({ data }: { data: ReportsData }) {
  const [granularity, setGranularity] = useState<ReportGranularity>("weekly");
  const periods = data[granularity];
  const current = periods.at(-1);
  const previous = periods.at(-2);
  const unit = granularity === "weekly" ? "week" : "month";

  const chartData = periods.map((p) => ({
    label: periodLabel(p.start, granularity),
    hours: Math.round((p.codingMinutes / 60) * 10) / 10,
    problemsSolved: p.problemsSolved,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {current && (
            <>
              This {unit} so far, starting {formatShortDate(current.start)}, compared with last {unit}.
            </>
          )}
        </p>
        <SegmentedControl size="md" label="Report period" options={granularityOptions} value={granularity} onChange={setGranularity} />
      </div>

      {current && (
        <section aria-label={`This ${unit}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <ComparisonStat label="Coding time" icon={Clock} value={formatMinutes(current.codingMinutes)} current={current} previous={previous} pick={(p) => p.codingMinutes} />
          <ComparisonStat label="Problems solved" icon={Code2} value={String(current.problemsSolved)} current={current} previous={previous} pick={(p) => p.problemsSolved} />
          <ComparisonStat label="Tasks completed" icon={ListChecks} value={String(current.tasksCompleted)} current={current} previous={previous} pick={(p) => p.tasksCompleted} />
          <ComparisonStat
            label="Goal completion"
            icon={CheckCircle2}
            value={`${completionRate(current.goalsCompleted, current.goalsSet)}%`}
            current={current}
            previous={previous}
            pick={(p) => completionRate(p.goalsCompleted, p.goalsSet)}
          />
        </section>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Coding hours" description={`Per ${unit}`}>
          <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
            <AreaChart data={chartData} margin={{ left: -16, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="fill-hours" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-hours)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--color-hours)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => `${v}h`} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
              <Area dataKey="hours" type="monotone" stroke="var(--color-hours)" strokeWidth={2} fill="url(#fill-hours)" isAnimationActive={false} />
            </AreaChart>
          </ChartContainer>
        </SectionCard>

        <SectionCard title="Problems solved" description={`Per ${unit}`}>
          <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
            <BarChart data={chartData} margin={{ left: -16, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={48} allowDecimals={false} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <Bar dataKey="problemsSolved" fill="var(--color-problemsSolved)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </SectionCard>
      </div>

      <SectionCard title="History" description={`Most recent ${unit} first`} contentClassName="px-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5 capitalize">{unit}</TableHead>
              <TableHead className="text-right">Coding</TableHead>
              <TableHead className="text-right">Problems</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Tasks</TableHead>
              <TableHead className="pr-5 text-right">Goals</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...periods].reverse().map((p, i) => (
              <TableRow key={p.start}>
                <TableCell className="pl-5">
                  {periodLabel(p.start, granularity)}
                  {i === 0 && <span className="ml-2 text-[11px] text-subtle-foreground">in progress</span>}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">{formatMinutes(p.codingMinutes)}</TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">{p.problemsSolved}</TableCell>
                <TableCell className="hidden text-right font-mono text-xs tabular-nums sm:table-cell">{p.tasksCompleted}</TableCell>
                <TableCell className="pr-5 text-right font-mono text-xs tabular-nums">
                  {p.goalsCompleted}/{p.goalsSet}
                  <span className="ml-1.5 text-subtle-foreground">{completionRate(p.goalsCompleted, p.goalsSet)}%</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>
    </div>
  );
}

interface ComparisonStatProps {
  label: string;
  icon: LucideIcon;
  value: string;
  current: ReportPeriod;
  previous: ReportPeriod | undefined;
  pick: (p: ReportPeriod) => number;
}

function ComparisonStat({ label, icon, value, current, previous, pick }: ComparisonStatProps) {
  const change = previous ? percentChange(pick(current), pick(previous)) : null;
  const trend = change === null || change === 0 ? "neutral" : change > 0 ? "up" : "down";
  return <StatCard label={label} value={value} icon={icon} change={`${formatChange(change)} vs previous`} trend={trend} />;
}
