import type { Project, ProjectStatus } from "../types";

/** Percentage of tasks done, rounded. A project with no tasks is 0%. */
export function projectProgress(project: Pick<Project, "tasks">): number {
  if (project.tasks.length === 0) return 0;
  return Math.round((project.tasks.filter((t) => t.done).length / project.tasks.length) * 100);
}

/** "Active" = being worked on now: in progress or about to ship. */
export function isActive(status: ProjectStatus): boolean {
  return status === "In progress" || status === "Shipping";
}
