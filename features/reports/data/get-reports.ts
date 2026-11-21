import type { ReportsData } from "../types";
import { sampleReports } from "./sample-data";

export async function getReports(): Promise<ReportsData> {
  return sampleReports;
}
