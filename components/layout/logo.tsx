import { cn } from "@/lib/utils";

/** DevOS wordmark: a small terminal-prompt glyph plus the product name. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-md bg-primary font-mono text-[11px] font-bold text-primary-foreground"
      >
        &gt;_
      </span>
      <span className="text-sm font-semibold tracking-tight">DevOS</span>
    </span>
  );
}
