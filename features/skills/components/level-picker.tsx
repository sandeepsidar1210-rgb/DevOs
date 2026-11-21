"use client";

import { cn } from "@/lib/utils";
import { SKILL_LEVELS } from "../lib/validation";
import { levelLabels, type SkillLevel } from "../types";

interface LevelPickerProps {
  skillName: string;
  level: SkillLevel;
  target: SkillLevel;
  onChange: (level: SkillLevel) => void;
}

/**
 * Five clickable segments. Filled = current level (green once the target
 * is reached), outlined = still to reach the target, faint = beyond it.
 * Each segment is a real button with a descriptive label, so it works with
 * keyboard and screen readers, and the hit area is taller than the bar.
 */
export function LevelPicker({ skillName, level, target, onChange }: LevelPickerProps) {
  return (
    <div role="group" aria-label={`${skillName} level: ${level} of 5 (${levelLabels[level]}), target ${target}`} className="flex">
      {SKILL_LEVELS.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-pressed={n === level}
          aria-label={`Set ${skillName} to level ${n} (${levelLabels[n]})`}
          title={`${n} · ${levelLabels[n]}`}
          className="group grid h-6 w-6 place-items-center rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className={cn(
              "h-1.5 w-5 rounded-full transition-colors",
              n <= level ? (level >= target ? "bg-success" : "bg-primary") : n <= target ? "border border-primary/50" : "bg-muted",
              "group-hover:ring-1 group-hover:ring-foreground/40",
            )}
          />
        </button>
      ))}
    </div>
  );
}
