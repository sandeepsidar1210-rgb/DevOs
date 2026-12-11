"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { formatMinutes, formatShortDate, formatWeekday } from "@/lib/format";
import { cn } from "@/lib/utils";
import { yAxisTicks } from "@/features/activity/lib/activity";
import type { ActivityDay } from "../types";

// Maps each data key to a label and a design-token colour.
// ChartContainer turns these into `--color-<key>` CSS variables.
const chartConfig = {
  projects: { label: "Projects", color: "var(--chart-1)" },
  dsa: { label: "DSA", color: "var(--chart-2)" },
  learning: { label: "Learning", color: "var(--chart-3)" },
} satisfies ChartConfig;

const ranges = [
  { value: 7, label: "7d" },
  { value: 14, label: "14d" },
] as const;

type Range = (typeof ranges)[number]["value"];

interface CodingActivityChartProps {
  data: ActivityDay[];
  /** Extra controls next to the range toggle (e.g. "Log time"). */
  actions?: ReactNode;
  /** Clicking a day's bar selects it (also reachable without a pointer via `children`). */
  onSelectDate?: (date: string) => void;
  /** Shown under the chart (e.g. the selected day's entries). */
  children?: ReactNode;
}

/**
 * Client Component: Recharts measures the DOM and handles hover, so it
 * must run in the browser. It receives plain data from the server page.
 */
export function CodingActivityChart({ data, actions, onSelectDate, children }: CodingActivityChartProps) {
  const [range, setRange] = useState<Range>(14);

  const visible = useMemo(() => data.slice(-range), [data, range]);
  const totalMinutes = visible.reduce((sum, d) => sum + d.projects + d.dsa + d.learning, 0);
  const dailyAverage = totalMinutes / Math.max(visible.length, 1);
  // Hour ticks that cover the tallest day (a day can now hold up to 24h).
  const ticks = useMemo(() => yAxisTicks(Math.max(0, ...visible.map((d) => d.projects + d.dsa + d.learning))), [visible]);

  return (
    <SectionCard
      title="Coding activity"
      description={
        <>
          <span className="font-mono text-foreground tabular-nums">{formatMinutes(totalMinutes)}</span> total ·{" "}
          <span className="font-mono tabular-nums">{formatMinutes(dailyAverage)}</span> daily avg
        </>
      }
      action={
        <div className="flex items-center gap-2">
          <SegmentedControl options={ranges} value={range} onChange={setRange} label="Date range" />
          {actions}
        </div>
      }
    >
      <ChartContainer config={chartConfig} className={cn("aspect-auto h-64 w-full", onSelectDate && "[&_.recharts-bar-rectangle]:cursor-pointer")}>
        <BarChart
          data={visible}
          margin={{ left: -16, right: 4, top: 4 }}
          barCategoryGap={range === 7 ? "30%" : "22%"}
          onClick={onSelectDate ? (state) => state?.activeLabel != null && onSelectDate(String(state.activeLabel)) : undefined}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            // Let Recharts drop labels that would overlap on narrow screens.
            interval="preserveStartEnd"
            minTickGap={20}
            tickFormatter={(value: string) => (range === 7 ? formatWeekday(value) : formatShortDate(value))}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={(value: number) => (value === 0 ? "0" : `${Math.round(value / 60)}h`)}
            ticks={ticks}
            domain={[0, ticks.at(-1) ?? 240]}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(value) => formatShortDate(String(value))}
                formatter={(value, name, item) => (
                  <>
                    <span className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
                    <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label}</span>
                    <span className="ml-auto pl-3 font-mono font-medium text-foreground tabular-nums">
                      {formatMinutes(Number(value))}
                    </span>
                  </>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="projects" stackId="a" isAnimationActive={false} fill="var(--color-projects)" />
          <Bar dataKey="dsa" stackId="a" isAnimationActive={false} fill="var(--color-dsa)" />
          <Bar dataKey="learning" stackId="a" isAnimationActive={false} fill="var(--color-learning)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ChartContainer>
      {children}
    </SectionCard>
  );
}
