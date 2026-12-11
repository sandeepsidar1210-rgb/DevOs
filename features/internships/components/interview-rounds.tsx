"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormButtons } from "@/components/shared/form-dialog";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SelectField } from "@/components/shared/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { formatShortDate } from "@/lib/format";
import { deleteRoundAction, saveRoundAction } from "../actions";
import { roundInputSchema } from "../lib/validation";
import { roundOutcomes, type Application, type InterviewRound, type RoundOutcome } from "../types";

/** The rounds of one application: list, add, edit, delete. */
export function InterviewRounds({ application }: { application: Application }) {
  const [editing, setEditing] = useState<InterviewRound | "new" | null>(application.rounds.length === 0 ? "new" : null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteRoundAction(id);
      if (!result.ok) setError(result.message ?? "Couldn't delete the round.");
    });
  }

  if (editing) {
    return <RoundForm applicationId={application.id} round={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />;
  }

  return (
    <div className="space-y-3">
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      {application.rounds.length === 0 && <p className="text-sm text-muted-foreground">No rounds yet.</p>}
      <ul className="space-y-2">
        {application.rounds.map((r) => (
          <li key={r.id} className="rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</p>
              <Badge variant={r.outcome === "Failed" ? "destructive" : r.outcome === "Passed" ? "default" : "outline"}>{r.outcome}</Badge>
              <Button variant="ghost" size="icon-xs" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete ${r.title}`} disabled={pending} onClick={() => remove(r.id)}>
                <Trash2 />
              </Button>
            </div>
            <p className="text-xs text-subtle-foreground">{r.date ? formatShortDate(r.date) : "No date yet"}</p>
            {r.notes && <p className="mt-1 text-xs break-words whitespace-pre-line text-muted-foreground">{r.notes}</p>}
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
        <Plus /> Add round
      </Button>
    </div>
  );
}

function RoundForm({ applicationId, round, onDone }: { applicationId: string; round?: InterviewRound; onDone: () => void }) {
  const form = useActionForm(
    { title: round?.title ?? "", date: round?.date ?? "", outcome: (round?.outcome ?? "Pending") as RoundOutcome, notes: round?.notes ?? "" },
    roundInputSchema,
    onDone,
  );
  const { values, set, errors, pending } = form;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.submit((v) => saveRoundAction(applicationId, round?.id ?? null, v));
      }}
    >
      <FormField id="round-title" label="Round" error={errors.title}>
        <Input {...fieldA11y("round-title", errors.title)} value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Technical interview 1" autoFocus />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="round-date" label="Date (optional)" error={errors.date}>
          <Input {...fieldA11y("round-date", errors.date)} type="date" value={values.date} onChange={(e) => set("date", e.target.value)} />
        </FormField>
        <SelectField
          id="round-outcome"
          label="Outcome"
          value={values.outcome}
          onChange={(v) => set("outcome", v as RoundOutcome)}
          options={roundOutcomes.map((o) => ({ value: o, label: o }))}
          error={errors.outcome}
        />
      </div>
      <FormField id="round-notes" label="Notes (optional)" error={errors.notes}>
        <Textarea
          {...fieldA11y("round-notes", errors.notes)}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          rows={4}
          placeholder="Questions asked, what went well, what to review"
        />
      </FormField>
      <InlineAlert message={form.formError} onDismiss={form.clearError} />
      <FormButtons pending={pending} label={round ? "Save changes" : "Add round"} onCancel={onDone} />
    </form>
  );
}
