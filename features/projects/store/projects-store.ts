import { useMemo } from "react";
import { newId } from "@/lib/guards";
import { createLocalStore } from "@/lib/local-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLocalStore } from "@/hooks/use-local-store";
import { sampleProjects } from "../data/sample-data";
import { createProject, deleteProject, sortByRecent, toggleTask, updateProject } from "../lib/mutations";
import { parseProjects, type ProjectInput } from "../lib/validation";
import type { Project } from "../types";

/**
 * Projects persistence (client-only, TEMPORARY until Milestone 3).
 * Seeded with the sample projects until the user changes something.
 * Import only from Client Components.
 */
export const projectsStore = createLocalStore<Project[]>({
  key: "devos:projects",
  version: 1,
  seed: sampleProjects,
  parse: parseProjects,
});

const now = () => new Date().toISOString();

export const projectActions = {
  create: (input: ProjectInput) => projectsStore.set((list) => createProject(list, input, newId(), now())),
  update: (id: string, input: ProjectInput) => projectsStore.set((list) => updateProject(list, id, input, now())),
  remove: (id: string) => projectsStore.set((list) => deleteProject(list, id)),
  toggleTask: (projectId: string, taskId: string) => projectsStore.set((list) => toggleTask(list, projectId, taskId, now())),
  resetToSample: () => projectsStore.reset(),
};

/**
 * All projects, most recently updated first, plus `ready`: false until the
 * browser's stored data has been read (render a skeleton until then).
 */
export function useProjects(): { projects: Project[]; ready: boolean } {
  const list = useLocalStore(projectsStore);
  const ready = useHydrated();
  const projects = useMemo(() => sortByRecent(list), [list]);
  return { projects, ready };
}
