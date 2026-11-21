"use client";

import { AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface InlineAlertProps {
  message: string | null;
  onDismiss: () => void;
  className?: string;
}

/** Small dismissible error banner for failed actions. Renders nothing when `message` is null. */
export function InlineAlert({ message, onDismiss, className }: InlineAlertProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn("flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive", className)}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">{message}</p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded p-0.5 hover:bg-destructive/15">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
