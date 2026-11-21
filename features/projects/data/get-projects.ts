import type { Project } from "../types";
import { sampleProjects } from "./sample-data";

/** Most recently updated first. Will query `Project` + `ProjectTask` in Milestone 3. */
export async function getProjects(): Promise<Project[]> {
  return [...sampleProjects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
