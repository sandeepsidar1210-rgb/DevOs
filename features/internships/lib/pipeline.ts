import { pipelineStages, type Application, type PipelineStage } from "../types";

export function groupByStage(apps: Application[]): Record<PipelineStage, Application[]> {
  const groups = Object.fromEntries(pipelineStages.map((s) => [s, [] as Application[]])) as Record<PipelineStage, Application[]>;
  for (const app of apps) if (app.stage !== "Rejected") groups[app.stage].push(app);
  return groups;
}

/** Applications actually sent (everything except the wishlist). */
export function submitted(apps: Application[]): Application[] {
  return apps.filter((a) => a.stage !== "Wishlist");
}

/**
 * Share of submitted applications that got any response beyond "Applied"
 * (assessment, interview, offer or rejection). Returns 0–100.
 */
export function responseRate(apps: Application[]): number {
  const sent = submitted(apps);
  if (sent.length === 0) return 0;
  const responded = sent.filter((a) => a.stage !== "Applied").length;
  return Math.round((responded / sent.length) * 100);
}
