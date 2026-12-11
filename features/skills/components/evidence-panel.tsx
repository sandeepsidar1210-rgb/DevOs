"use client";

import { useState, useTransition } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormButtons } from "@/components/shared/form-dialog";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SelectField } from "@/components/shared/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { addEvidenceAction, deleteEvidenceAction } from "../growth-actions";
import { evidenceInputSchema, type NamedOption, type SkillGrowth } from "../lib/growth";

interface PanelProps {
  skillId: string;
  growth: SkillGrowth;
  onClose: () => void;
}

/** What backs up a skill's level: projects, solved problems, links. */
export function EvidencePanel({ skillId, growth, onClose }: PanelProps) {
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pending, startTransition] = useTransition();
  const items = growth.evidence.filter((e) => e.skillId === skillId);

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteEvidenceAction(id);
      if (!result.ok) setError(result.message ?? "Couldn't delete the evidence.");
    });
  }

  return (
    <div className="min-w-0 space-y-5">
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((e) => (
            <li key={e.id} className="flex items-start gap-2 rounded-lg border px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm break-words">{e.title}</p>
                {e.source && (
                  <p className="text-xs text-subtle-foreground">
                    {e.source.kind === "project" ? "Project" : "Problem"}: {e.source.name}
                  </p>
                )}
              </div>
              {e.url && (
                <Button asChild variant="ghost" size="icon-xs">
                  <a href={e.url} target="_blank" rel="noopener noreferrer" aria-label={`Open link for ${e.title}`}>
                    <ExternalLink />
                  </a>
                </Button>
              )}
              <Button variant="ghost" size="icon-xs" disabled={pending} aria-label={`Delete ${e.title}`} onClick={() => remove(e.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <EvidenceForm key={formKey} skillId={skillId} growth={growth} onDone={() => setFormKey((k) => k + 1)} onClose={onClose} />
    </div>
  );
}

const toOptions = (list: NamedOption[]) => list.map((o) => ({ value: o.id, label: o.name }));

function EvidenceForm({ skillId, growth, onDone, onClose }: PanelProps & { onDone: () => void }) {
  const form = useActionForm({ title: "", url: "", projectId: null as string | null, userProblemId: null as string | null }, evidenceInputSchema, onDone);
  const { values, set, errors, pending } = form;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.submit((v) => addEvidenceAction(skillId, v));
      }}
    >
      <FormField id="evidence-title" label="What shows this skill?" error={errors.title}>
        <Input {...fieldA11y("evidence-title", errors.title)} value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Built the auth flow with sessions" autoFocus />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id="evidence-project" label="Project (optional)" value={values.projectId} onChange={(v) => set("projectId", v)} options={toOptions(growth.projects)} noneLabel="None" error={errors.projectId} />
        <SelectField id="evidence-problem" label="Solved problem (optional)" value={values.userProblemId} onChange={(v) => set("userProblemId", v)} options={toOptions(growth.problems)} noneLabel="None" error={errors.userProblemId} />
      </div>
      <FormField id="evidence-url" label="Link (optional)" error={errors.url}>
        <Input {...fieldA11y("evidence-url", errors.url)} value={values.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" />
      </FormField>
      <InlineAlert message={form.formError} onDismiss={form.clearError} />
      <FormButtons pending={pending} label="Add evidence" onCancel={onClose} />
    </form>
  );
}
