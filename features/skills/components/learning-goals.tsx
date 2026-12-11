"use client";

import { useState, useTransition } from "react";
import { BookOpen, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogShell, FormButtons } from "@/components/shared/form-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionCard } from "@/components/shared/section-card";
import { SelectField } from "@/components/shared/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { useDialogState } from "@/hooks/use-dialog-state";
import { deleteLearningGoalAction, saveLearningGoalAction } from "../growth-actions";
import { learningGoalInputSchema, type LearningGoal } from "../lib/growth";
import type { UserSkill } from "../types";

type DialogTarget = { type: "create" } | { type: "edit"; goal: LearningGoal };

/** Things to learn, with a resource link and progress. */
export function LearningGoals({ goals, skills }: { goals: LearningGoal[]; skills: UserSkill[] }) {
  const dialog = useDialogState<DialogTarget>();
  const editing = dialog.target?.type === "edit" ? dialog.target.goal : undefined;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteLearningGoalAction(id);
      if (!result.ok) setError(result.message ?? "Couldn't delete the learning goal.");
    });
  }

  return (
    <SectionCard
      title="Learning goals"
      description="What you're studying, and where"
      action={
        <Button variant="outline" size="xs" onClick={() => dialog.open({ type: "create" })}>
          <Plus /> Add learning goal
        </Button>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} className="mb-3" />
      {goals.length === 0 ? (
        <EmptyState icon={BookOpen} title="No learning goals yet" description="Add a course, book or topic you want to finish." className="py-4" />
      ) : (
        <ul className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          {goals.map((g) => {
            const skill = skills.find((s) => s.id === g.skillId);
            return (
              <li key={g.id} className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="min-w-0 flex-1 truncate text-sm">
                    {g.title}
                    {skill && <span className="ml-2 text-xs text-subtle-foreground">{skill.name}</span>}
                  </p>
                  {g.url && (
                    <Button asChild variant="ghost" size="icon-xs">
                      <a href={g.url} target="_blank" rel="noopener noreferrer" aria-label={`Open resource for ${g.title}`}>
                        <ExternalLink />
                      </a>
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-xs" aria-label={`Edit ${g.title}`} onClick={() => dialog.open({ type: "edit", goal: g })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`Delete ${g.title}`} disabled={pending} onClick={() => remove(g.id)}>
                    <Trash2 />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <ProgressBar value={g.progress} label={`${g.title} progress`} tone={g.progress === 100 ? "success" : "primary"} className="flex-1" />
                  <span className="w-9 text-right font-mono text-xs text-muted-foreground tabular-nums">{g.progress}%</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <DialogShell
        open={dialog.isOpen("create") || dialog.isOpen("edit")}
        onOpenChange={(open) => !open && dialog.close()}
        title={editing ? "Edit learning goal" : "Add learning goal"}
        description="Something specific you want to learn."
      >
        <LearningGoalForm key={editing?.id ?? "new"} goal={editing} skills={skills} onDone={dialog.close} />
      </DialogShell>
    </SectionCard>
  );
}

function LearningGoalForm({ goal, skills, onDone }: { goal?: LearningGoal; skills: UserSkill[]; onDone: () => void }) {
  const form = useActionForm({ title: goal?.title ?? "", url: goal?.url ?? "", skillId: goal?.skillId ?? null, progress: goal?.progress ?? 0 }, learningGoalInputSchema, onDone);
  const { values, set, errors, pending } = form;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.submit((v) => saveLearningGoalAction(goal?.id ?? null, v));
      }}
    >
      <FormField id="learn-title" label="Goal" error={errors.title}>
        <Input {...fieldA11y("learn-title", errors.title)} value={values.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Finish the OS course" autoFocus />
      </FormField>
      <SelectField id="learn-skill" label="Skill (optional)" value={values.skillId} onChange={(v) => set("skillId", v)} options={skills.map((s) => ({ value: s.id, label: s.name }))} noneLabel="None" error={errors.skillId} />
      <FormField id="learn-url" label="Resource link (optional)" error={errors.url}>
        <Input {...fieldA11y("learn-url", errors.url)} value={values.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" />
      </FormField>
      <FormField id="learn-progress" label={`Progress: ${values.progress}%`} error={errors.progress}>
        <input id="learn-progress" type="range" min={0} max={100} step={5} value={values.progress} onChange={(e) => set("progress", Number(e.target.value))} className="accent-primary" />
      </FormField>
      <InlineAlert message={form.formError} onDismiss={form.clearError} />
      <FormButtons pending={pending} label={goal ? "Save changes" : "Add goal"} onCancel={onDone} />
    </form>
  );
}
