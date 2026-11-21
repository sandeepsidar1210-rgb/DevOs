import { Clock, Code2, Flame, type LucideIcon } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import type { OverviewStat } from "../types";
import { ActiveProjectsStat } from "./active-projects-stat";

const icons: Record<OverviewStat["id"], LucideIcon> = {
  codingTime: Clock,
  dsaSolved: Code2,
  streak: Flame,
};

/**
 * Server-computed stats plus the live, client-side "Active projects" card
 * (projects are stored in the browser until Milestone 3).
 */
export function OverviewStats({ stats }: { stats: OverviewStat[] }) {
  const card = (s: OverviewStat) => (
    <StatCard key={s.id} label={s.label} value={s.value} change={s.change} trend={s.trend} icon={icons[s.id]} />
  );
  const byId = (id: OverviewStat["id"]) => stats.filter((s) => s.id === id).map(card);

  return (
    <section aria-label="Overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {byId("codingTime")}
      {byId("dsaSolved")}
      <ActiveProjectsStat />
      {byId("streak")}
    </section>
  );
}
