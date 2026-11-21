import { cn } from "@/lib/utils";

/** Placeholder block shown while content loads (shadcn/ui skeleton). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden className={cn("animate-pulse rounded-md bg-accent", className)} {...props} />;
}

export { Skeleton };
