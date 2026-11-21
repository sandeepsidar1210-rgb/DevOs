import { isOneOf, isRecord, isString, isStringArray, parseArray } from "@/lib/guards";
import { projectStatuses, type Project, type ProjectStatus, type ProjectTask } from "../types";

export const PROJECT_LIMITS = {
  name: 60,
  description: 160,
  stackItems: 8,
  stackItem: 24,
  tasks: 30,
  task: 100,
} as const;

/** What the form edits. Strings stay raw until validated. */
export interface ProjectFormValues {
  name: string;
  description: string;
  status: ProjectStatus;
  /** Comma-separated, e.g. "React, Node.js". */
  stack: string;
  tasks: ProjectTask[];
}

/** Clean, validated data ready to save. */
export interface ProjectInput {
  name: string;
  description: string;
  status: ProjectStatus;
  stack: string[];
  tasks: ProjectTask[];
}

export type ProjectErrors = Partial<Record<keyof ProjectFormValues, string>>;

export type ValidationResult<T, E> = { ok: true; data: T } | { ok: false; errors: E };

/** "react, , Node.js, React" → ["react", "Node.js"] (trimmed, empties dropped, case-insensitive de-dupe). */
export function parseStack(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const item = part.trim();
    if (item && !seen.has(item.toLowerCase())) {
      seen.add(item.toLowerCase());
      out.push(item);
    }
  }
  return out;
}

/**
 * Validate form values. `existingNames` (other projects' names) enforces
 * unique names. The same rules will run server-side in Milestone 5 —
 * client validation is for UX, server validation is for security.
 */
export function validateProject(values: ProjectFormValues, existingNames: string[]): ValidationResult<ProjectInput, ProjectErrors> {
  const errors: ProjectErrors = {};
  const name = values.name.trim();
  const description = values.description.trim();
  const stack = parseStack(values.stack);
  const tasks = values.tasks.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title !== "");

  if (!name) errors.name = "Name is required.";
  else if (name.length > PROJECT_LIMITS.name) errors.name = `Keep it under ${PROJECT_LIMITS.name} characters.`;
  else if (existingNames.some((n) => n.toLowerCase() === name.toLowerCase())) errors.name = "You already have a project with this name.";

  if (description.length > PROJECT_LIMITS.description) errors.description = `Keep it under ${PROJECT_LIMITS.description} characters.`;

  if (!isOneOf(projectStatuses, values.status)) errors.status = "Pick a status.";

  if (stack.length > PROJECT_LIMITS.stackItems) errors.stack = `Up to ${PROJECT_LIMITS.stackItems} technologies.`;
  else if (stack.some((s) => s.length > PROJECT_LIMITS.stackItem)) errors.stack = `Each technology must be under ${PROJECT_LIMITS.stackItem} characters.`;

  if (tasks.length > PROJECT_LIMITS.tasks) errors.tasks = `Up to ${PROJECT_LIMITS.tasks} tasks.`;
  else if (tasks.some((t) => t.title.length > PROJECT_LIMITS.task)) errors.tasks = `Each task must be under ${PROJECT_LIMITS.task} characters.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { name, description, status: values.status, stack, tasks } };
}

/**
 * Check the *shape* of form values sent to a Server Action. Server Actions
 * are public HTTP endpoints, so the argument can be anything; this runs
 * before `validateProject` (which assumes the right types).
 */
export function parseProjectFormValues(raw: unknown): ProjectFormValues | null {
  if (!isRecord(raw)) return null;
  const { name, description, status, stack, tasks } = raw;
  if (!isString(name) || !isString(description) || !isString(stack) || !isOneOf(projectStatuses, status)) return null;
  const parsedTasks = parseArray(tasks, (t) =>
    isRecord(t) && isString(t.id) && isString(t.title) && typeof t.done === "boolean" ? { id: t.id, title: t.title, done: t.done } : null,
  );
  if (!parsedTasks) return null;
  return { name, description, status, stack, tasks: parsedTasks };
}

/** Validate a project read from storage (untrusted JSON). */
export function parseProject(raw: unknown): Project | null {
  if (!isRecord(raw)) return null;
  const { id, name, description, status, stack, tasks, updatedAt } = raw;
  if (!isString(id) || !isString(name) || !isString(description) || !isString(updatedAt)) return null;
  if (!isOneOf(projectStatuses, status) || !isStringArray(stack)) return null;
  const parsedTasks = parseArray(tasks, (t) =>
    isRecord(t) && isString(t.id) && isString(t.title) && typeof t.done === "boolean" ? { id: t.id, title: t.title, done: t.done } : null,
  );
  if (!parsedTasks) return null;
  return { id, name, description, status, stack, tasks: parsedTasks, updatedAt };
}

export function parseProjects(raw: unknown): Project[] | null {
  return parseArray(raw, parseProject);
}
