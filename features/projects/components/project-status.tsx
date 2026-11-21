import { cn } from "@/lib/utils";
import type { ProjectStatus as Status } from "../types";

export const projectStatusStyle: Record<Status, { dot: string; text: string; tone: "primary" | "success" | "muted" }> = {
  Planning: { dot: "bg-subtle-foreground", text: "text-muted-foreground", tone: "muted" },
  "In progress": { dot: "bg-primary", text: "text-primary", tone: "primary" },
  Shipping: { dot: "bg-success", text: "text-success", tone: "success" },
  Paused: { dot: "bg-warning", text: "text-warning", tone: "muted" },
};

/** Coloured dot + label, shared by the dashboard and the Projects page. */
export function ProjectStatus({ status }: { status: Status }) {
  const s = projectStatusStyle[status];
  return (
    <span className={cn("flex shrink-0 items-center gap-1.5 text-xs", s.text)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} aria-hidden />
      {status}
    </span>
  );
}
