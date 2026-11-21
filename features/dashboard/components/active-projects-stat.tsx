"use client";

import { FolderKanban } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { isActive } from "@/features/projects/lib/progress";
import { useProjects } from "@/features/projects/store/projects-store";

/** Live count from the projects store (see RecentProjects for why it's a Client Component). */
export function ActiveProjectsStat() {
  const { projects, ready } = useProjects();
  const active = projects.filter((p) => isActive(p.status)).length;
  const shipping = projects.filter((p) => p.status === "Shipping").length;
  return (
    <StatCard
      label="Active projects"
      value={ready ? String(active) : "–"}
      change={!ready ? "Loading…" : shipping > 0 ? `${shipping} shipping soon` : "None shipping yet"}
      trend="neutral"
      icon={FolderKanban}
    />
  );
}
