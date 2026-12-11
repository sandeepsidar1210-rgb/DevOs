"use client";

import { useState, useTransition } from "react";
import { FormButtons } from "@/components/shared/form-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SelectField } from "@/components/shared/select-field";
import { linkRepositoryAction } from "@/features/github/actions";
import type { Project } from "../types";

interface Props {
  project: Project;
  repositories: { id: string; name: string }[];
  onDone: () => void;
}

export function LinkRepositoryForm({ project, repositories, onDone }: Props) {
  const [value, setValue] = useState<string | null>(project.repository?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (repositories.length === 0) return <p className="text-sm text-muted-foreground">No repositories yet. Connect and sync GitHub on the GitHub Analytics page.</p>;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await linkRepositoryAction(project.id, value);
          if (result.ok) onDone();
          else setError(result.message ?? "Couldn't link the repository.");
        });
      }}
    >
      <SelectField id="project-repository" label="Repository" value={value} onChange={setValue} options={repositories.map((r) => ({ value: r.id, label: r.name }))} noneLabel="None" />
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      <FormButtons pending={pending} label="Save" onCancel={onDone} />
    </form>
  );
}
