import type { DashboardData } from "../types";
import { sampleDashboardData } from "./sample-data";

/**
 * Data-access entry point for the dashboard.
 *
 * It's `async` on purpose: in Milestone 3 this will query PostgreSQL
 * via Prisma (scoped to the signed-in user). Callers already `await` it,
 * so swapping the implementation won't touch any component.
 */
export async function getDashboardData(): Promise<DashboardData> {
  return sampleDashboardData;
}

/** True while the dashboard is backed by sample data. Drives the UI badge. */
export const isUsingSampleData = true;
