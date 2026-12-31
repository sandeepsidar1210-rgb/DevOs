import { cn } from "@/lib/utils";
import type { Difficulty } from "../types";

export const difficultyStyle: Record<Difficulty, { text: string; bg: string; bar: string }> = {
  Unknown: { text: "text-muted-foreground", bg: "bg-muted", bar: "bg-muted-foreground" },
  Easy: { text: "text-success", bg: "bg-success/10", bar: "bg-success" },
  Medium: { text: "text-warning", bg: "bg-warning/10", bar: "bg-warning" },
  Hard: { text: "text-destructive", bg: "bg-destructive/10", bar: "bg-destructive" },
};

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const s = difficultyStyle[difficulty];
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", s.text, s.bg)}>{difficulty}</span>;
}
