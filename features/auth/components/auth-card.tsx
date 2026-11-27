import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="gap-0 p-6 shadow-none">
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{description}</p>
      {children}
    </Card>
  );
}

export function AuthCardSkeleton() {
  return (
    <Card className="gap-3 p-6 shadow-none" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-4 h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </Card>
  );
}
