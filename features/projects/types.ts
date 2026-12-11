export const projectStatuses = ["Planning", "In progress", "Shipping", "Paused"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
}

/** Maps to `Project` + `ProjectTask` in the DB design. */
export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  stack: string[];
  tasks: ProjectTask[];
  /** The linked GitHub repository, if any. */
  repository?: { id: string; name: string; url: string } | null;
  /** ISO datetime of last activity. */
  updatedAt: string;
}
