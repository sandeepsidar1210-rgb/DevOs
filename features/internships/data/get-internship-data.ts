import type { Application, PrepItem } from "../types";
import { sampleApplications, samplePrepItems } from "./sample-data";

/** Most recently updated first. Will query `Application` in Milestone 3. */
export async function getApplications(): Promise<Application[]> {
  return [...sampleApplications].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getPrepItems(): Promise<PrepItem[]> {
  return samplePrepItems;
}
