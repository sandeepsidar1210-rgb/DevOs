import { cn } from "@/lib/utils";

interface ProgressBarProps {
  /** 0–100; values outside the range are clamped. */
  value: number;
  label: string;
  tone?: "primary" | "success" | "muted";
  className?: string;
}

const toneClass = {
  primary: "bg-primary",
  success: "bg-success",
  muted: "bg-subtle-foreground",
} as const;

/**
 * Lightweight, server-renderable progress bar. We use this instead of the
 * Radix-based shadcn `Progress` (a Client Component) because it needs no
 * interactivity, and it supports colour tones.
 */
export function ProgressBar({ value, label, tone = "primary", className }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", toneClass[tone])} style={{ width: `${clamped}%` }} />
    </div>
  );
}
