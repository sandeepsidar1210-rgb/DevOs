import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Loading placeholder shaped like the project toolbar + cards. */
export function ProjectsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading projects">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 flex-1 sm:max-w-xs" />
        <Skeleton className="ml-auto h-8 w-32" />
      </div>
      <Skeleton className="h-8 w-80 max-w-full" />
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i}>
            <Card className="gap-3 p-5 shadow-none">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="mt-4 h-1.5 w-full" />
              <Skeleton className="mt-4 h-3 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
