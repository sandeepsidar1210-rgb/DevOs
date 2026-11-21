import { Skeleton } from "@/components/ui/skeleton";

/** Loading placeholder shaped like the skills page. */
export function SkillsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading skills">
      <div className="flex justify-end">
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
