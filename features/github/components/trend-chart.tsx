"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const config = {
  commits: { label: "Commits", color: "var(--chart-1)" },
  pullRequests: { label: "Pull requests", color: "var(--chart-2)" },
} satisfies ChartConfig;

const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

/** Commits and pull requests per month. */
export function TrendChart({ months }: { months: { month: string; commits: number; pullRequests: number }[] }) {
  const data = months.map((m) => ({ ...m, label: monthLabel.format(new Date(`${m.month}T00:00:00Z`)) }));
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: -16, right: 8, top: 8 }} barGap={2}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis tickLine={false} axisLine={false} width={48} allowDecimals={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="commits" fill="var(--color-commits)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="pullRequests" fill="var(--color-pullRequests)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}
