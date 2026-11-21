"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { DatabaseZap, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { importBrowserDataAction } from "../actions";

/** localStorage keys used by Milestone 2b (`{ version: 1, data: [...] }`). */
const KEYS = { projects: "devos:projects", skills: "devos:skills" } as const;

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function dataFrom(raw: string | null): unknown[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; data?: unknown };
    return parsed.version === 1 && Array.isArray(parsed.data) ? parsed.data : null;
  } catch {
    return null;
  }
}

// Snapshot = the raw stored strings. Strings compare by value, so the
// snapshot is stable between renders as useSyncExternalStore requires.
const SEPARATOR = "\u0000";
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const getSnapshot = () => `${readKey(KEYS.projects) ?? ""}${SEPARATOR}${readKey(KEYS.skills) ?? ""}`;
const getServerSnapshot = () => SEPARATOR; // server: nothing stored → no banner

/**
 * Shown only if this browser still holds data from the localStorage era
 * (Milestone 2b). Offers a one-time import into the database, or discarding it.
 */
export function ImportBanner() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ kind: "done" | "error"; text: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const [rawProjects, rawSkills] = snapshot.split(SEPARATOR);
  const projects = dataFrom(rawProjects || null);
  const skills = dataFrom(rawSkills || null);
  const hasData = (projects?.length ?? 0) + (skills?.length ?? 0) > 0 || Boolean(rawProjects || rawSkills);

  function clearBrowserData() {
    try {
      window.localStorage.removeItem(KEYS.projects);
      window.localStorage.removeItem(KEYS.skills);
    } catch {
      /* ignore */
    }
    // `storage` events don't fire in the tab that made the change, so nudge subscribers.
    window.dispatchEvent(new StorageEvent("storage"));
  }

  function runImport() {
    startTransition(async () => {
      const result = await importBrowserDataAction({ projects, skills });
      if (!result.ok) return setStatus({ kind: "error", text: result.message });
      clearBrowserData();
      const p = result.projects;
      const s = result.skills;
      setStatus({
        kind: "done",
        text: `Imported ${p.imported} project${p.imported === 1 ? "" : "s"} and ${s.imported} skill${s.imported === 1 ? "" : "s"}${
          p.skipped + s.skipped > 0 ? ` (${p.skipped + s.skipped} skipped: already in the database or invalid)` : ""
        }.`,
      });
    });
  }

  if (status) {
    return (
      <div
        role="status"
        className={`mb-6 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
          status.kind === "done" ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive"
        }`}
      >
        <p className="flex-1">{status.text}</p>
        <button type="button" onClick={() => setStatus(null)} aria-label="Dismiss" className="rounded p-0.5 hover:bg-foreground/10">
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  if (!hasData) return null;

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-lg border border-chart-2/30 bg-chart-2/10 px-4 py-3 text-sm sm:flex-row sm:items-center">
      <DatabaseZap className="hidden size-5 shrink-0 text-chart-2 sm:block" aria-hidden />
      <p className="flex-1">
        <span className="font-medium">This browser has data from before the database</span>{" "}
        <span className="text-muted-foreground">
          ({projects?.length ?? 0} projects, {skills?.length ?? 0} skills). Import it once; items that already exist are skipped.
        </span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmDiscard(true)}>
          Discard
        </Button>
        <Button size="sm" disabled={pending} onClick={runImport}>
          {pending && <Loader2 className="animate-spin" />} Import
        </Button>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard browser data?"
        description="The projects and skills saved in this browser will be deleted without importing them. Your database data isn't affected."
        confirmLabel="Discard"
        destructive
        onConfirm={clearBrowserData}
      />
    </div>
  );
}
