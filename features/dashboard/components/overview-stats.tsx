import { Clock, Code2, Flame, FolderKanban, type LucideIcon } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import type { OverviewStat } from "../types";

const icons: Record<OverviewStat["id"], LucideIcon> = {
  codingTime: Clock,
  dsaSolved: Code2,
  activeProjects: FolderKanban,
  streak: Flame,
};

export function OverviewStats({ stats }: { stats: OverviewStat[] }) {
  return (
    <section aria-label="Overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map((s) => (
        <StatCard key={s.id} label={s.label} value={s.value} change={s.change} trend={s.trend} icon={icons[s.id]} />
      ))}
    </section>
  );
}
