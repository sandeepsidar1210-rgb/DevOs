"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

/**
 * Catches errors thrown while rendering any page inside the app shell.
 * The sidebar and top bar (from the layout above) stay usable.
 *
 * Next 16 passes `error: unknown` and a `retry()` that re-fetches and
 * re-renders the segment. Errors from Server Components arrive with a
 * generic message plus a `digest` id, so server details never leak.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Server errors are already reported by instrumentation.ts (M10) under this digest.
    // Browser-side errors stay in the browser console: there is no client error endpoint.
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : undefined;
  // In development Next forwards the real message (e.g. "DATABASE_URL is not set"); in production it's
  // replaced by a generic one, so showing it here never leaks server details to users.
  const devMessage = process.env.NODE_ENV === "development" && error instanceof Error ? error.message : undefined;

  return (
    <Card className="border-dashed shadow-none">
      <EmptyState
        icon={AlertTriangle}
        title="Something went wrong"
        description={
          <>
            This page failed to load. Try again, or pick another module from the sidebar.
            {devMessage && <span className="mt-3 block rounded-md bg-muted px-3 py-2 text-left font-mono text-xs text-foreground">{devMessage}</span>}
            {digest && <span className="mt-2 block font-mono text-xs text-subtle-foreground">Error id: {digest}</span>}
          </>
        }
        action={
          <Button variant="outline" size="sm" onClick={() => retry()}>
            <RotateCw /> Try again
          </Button>
        }
      />
    </Card>
  );
}
