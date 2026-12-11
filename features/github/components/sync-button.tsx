"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { syncGitHubAction } from "../actions";

/** Manual sync; also syncs by itself once per visit when the data is stale. */
export function SyncButton({ stale, status }: { stale: boolean; status: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const autoSynced = useRef(false);

  function sync() {
    startTransition(async () => {
      const result = await syncGitHubAction();
      setError(result.ok ? null : (result.message ?? "Couldn't sync with GitHub."));
    });
  }

  useEffect(() => {
    if (!stale || autoSynced.current) return;
    autoSynced.current = true;
    sync();
  }, [stale]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
      <p role="status" className={cn("text-xs", error && !pending ? "text-destructive" : "text-subtle-foreground")}>
        {pending ? "Syncing with GitHub…" : (error ?? status)}
      </p>
      <Button variant="outline" size="sm" onClick={sync} disabled={pending}>
        <RefreshCw className={cn(pending && "animate-spin")} /> Sync now
      </Button>
    </div>
  );
}
