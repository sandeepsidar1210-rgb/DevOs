import { cn } from "@/lib/utils";
import { levelLabels, type SkillLevel } from "../types";

const LEVELS: SkillLevel[] = [1, 2, 3, 4, 5];

/**
 * Five segments: filled = current level, outlined = still to reach the
 * target, faint = beyond the target.
 */
export function LevelMeter({ level, target }: { level: SkillLevel; target: SkillLevel }) {
  return (
    <div
      role="img"
      aria-label={`Level ${level} (${levelLabels[level]}), target ${target} (${levelLabels[target]})`}
      className="flex gap-1"
    >
      {LEVELS.map((n) => (
        <span
          key={n}
          className={cn(
            "h-1.5 w-5 rounded-full",
            n <= level ? (level >= target ? "bg-success" : "bg-primary") : n <= target ? "border border-primary/50" : "bg-muted",
          )}
        />
      ))}
    </div>
  );
}
