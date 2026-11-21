"use client";

import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * A compact "pick one" toggle (7d / 14d, All / Easy / Medium…).
 * Generic over the value type, so `onChange` is typed to exactly the
 * values you pass in — no casting at the call site.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "sm",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-md border p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "rounded-[5px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            size === "sm" ? "px-2 py-0.5 font-mono text-xs" : "px-2.5 py-1 text-xs",
            value === o.value ? "bg-accent text-foreground" : "text-subtle-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
