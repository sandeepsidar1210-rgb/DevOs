"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { InlineAlert } from "@/components/shared/inline-alert";
import type { ActionResult } from "@/lib/action-result";
import { newId } from "@/lib/guards";
import { PROJECT_LIMITS, validateProject, type ProjectErrors, type ProjectFormValues } from "../lib/validation";
import { projectStatuses, type Project, type ProjectStatus } from "../types";

interface ProjectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing; absent when creating. */
  project?: Project;
  /** Names of the *other* projects, for instant client-side uniqueness feedback. */
  otherNames: string[];
  /** Calls a Server Action, which validates again (the client can't be trusted). */
  onSave: (values: ProjectFormValues) => Promise<ActionResult<ProjectErrors>>;
}

/**
 * Create/edit dialog. Radix unmounts the content when closed, so the form
 * below starts with fresh state every time it opens.
 */
export function ProjectFormDialog({ open, onOpenChange, project, otherNames, onSave }: ProjectFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>{project ? "Update details and tasks." : "Track a project, its stack and its tasks."}</DialogDescription>
        </DialogHeader>
        <ProjectForm
          project={project}
          otherNames={otherNames}
          onCancel={() => onOpenChange(false)}
          onSave={onSave}
          onSaved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function toFormValues(project?: Project): ProjectFormValues {
  return {
    name: project?.name ?? "",
    description: project?.description ?? "",
    status: project?.status ?? "Planning",
    stack: project?.stack.join(", ") ?? "",
    tasks: project?.tasks ?? [],
  };
}

interface ProjectFormProps {
  project?: Project;
  otherNames: string[];
  onSave: (values: ProjectFormValues) => Promise<ActionResult<ProjectErrors>>;
  onSaved: () => void;
  onCancel: () => void;
}

function ProjectForm({ project, otherNames, onSave, onSaved, onCancel }: ProjectFormProps) {
  const [values, setValues] = useState(() => toFormValues(project));
  const [errors, setErrors] = useState<ProjectErrors>({});
  const [newTask, setNewTask] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    // Clear a field's error as soon as the user edits it.
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function addTask() {
    const title = newTask.trim();
    if (!title) return;
    set("tasks", [...values.tasks, { id: newId(), title, done: false }]);
    setNewTask("");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    // 1. Instant feedback with the shared rules…
    const check = validateProject(values, otherNames);
    if (!check.ok) return setErrors(check.errors);
    // 2. …then the server validates again and saves.
    setFormError(null);
    startTransition(async () => {
      const result = await onSave(values);
      if (result.ok) return onSaved();
      if (result.fieldErrors) setErrors(result.fieldErrors);
      if (result.message) setFormError(result.message);
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="grid gap-4">
      <FormField id="project-name" label="Name" error={errors.name}>
        <Input
          {...fieldA11y("project-name", errors.name)}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={PROJECT_LIMITS.name + 20}
          autoFocus
          placeholder="e.g. Portfolio site"
        />
      </FormField>

      <FormField id="project-description" label="Description" error={errors.description} hint={`${values.description.length}/${PROJECT_LIMITS.description}`}>
        <Textarea
          {...fieldA11y("project-description", errors.description, "hint")}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          rows={2}
          placeholder="What is it, in one line?"
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="project-status" label="Status" error={errors.status}>
          <Select value={values.status} onValueChange={(v) => set("status", v as ProjectStatus)}>
            <SelectTrigger {...fieldA11y("project-status", errors.status)} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projectStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField id="project-stack" label="Tech stack" error={errors.stack} hint="Comma-separated">
          <Input
            {...fieldA11y("project-stack", errors.stack, "hint")}
            value={values.stack}
            onChange={(e) => set("stack", e.target.value)}
            placeholder="React, Node.js"
          />
        </FormField>
      </div>

      <FormField id="project-new-task" label={`Tasks (${values.tasks.filter((t) => t.done).length}/${values.tasks.length} done)`} error={errors.tasks}>
        {values.tasks.length > 0 && (
          <ul className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-1.5">
            {values.tasks.map((task) => (
              <li key={task.id} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-accent/50">
                <Checkbox
                  checked={task.done}
                  aria-label={`Mark "${task.title}" ${task.done ? "not done" : "done"}`}
                  onCheckedChange={(v) => set("tasks", values.tasks.map((t) => (t.id === task.id ? { ...t, done: v === true } : t)))}
                />
                <Input
                  value={task.title}
                  aria-label="Task title"
                  onChange={(e) => set("tasks", values.tasks.map((t) => (t.id === task.id ? { ...t, title: e.target.value } : t)))}
                  className="h-7 border-transparent bg-transparent px-1.5 shadow-none dark:bg-transparent"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove task "${task.title}"`}
                  onClick={() => set("tasks", values.tasks.filter((t) => t.id !== task.id))}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            {...fieldA11y("project-new-task", errors.tasks)}
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds a task instead of submitting the whole form.
              if (e.key === "Enter") {
                e.preventDefault();
                addTask();
              }
            }}
            placeholder="Add a task and press Enter"
          />
          <Button type="button" variant="outline" size="icon" aria-label="Add task" onClick={addTask} disabled={!newTask.trim()}>
            <Plus />
          </Button>
        </div>
      </FormField>

      <InlineAlert message={formError} onDismiss={() => setFormError(null)} />

      <DialogFooter className="pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {project ? "Save changes" : "Create project"}
        </Button>
      </DialogFooter>
    </form>
  );
}
