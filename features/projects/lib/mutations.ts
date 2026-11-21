import type { Project } from "../types";
import type { ProjectInput } from "./validation";

/**
 * Pure state transitions for the project list. They never mutate their
 * input and take `id`/`now` as arguments, so they're deterministic and
 * easy to test. The store calls them; in Milestone 5 the same logic moves
 * behind Server Actions.
 */

export function createProject(list: Project[], input: ProjectInput, id: string, now: string): Project[] {
  return [{ id, ...input, updatedAt: now }, ...list];
}

export function updateProject(list: Project[], id: string, input: ProjectInput, now: string): Project[] {
  return list.map((p) => (p.id === id ? { ...p, ...input, updatedAt: now } : p));
}

export function deleteProject(list: Project[], id: string): Project[] {
  return list.filter((p) => p.id !== id);
}

export function toggleTask(list: Project[], projectId: string, taskId: string, now: string): Project[] {
  return list.map((p) =>
    p.id === projectId
      ? { ...p, updatedAt: now, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)) }
      : p,
  );
}

/** Most recently updated first. */
export function sortByRecent(list: Project[]): Project[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Case-insensitive search across name, description and stack. */
export function searchProjects(list: Project[], query: string): Project[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.stack.some((s) => s.toLowerCase().includes(q)),
  );
}
