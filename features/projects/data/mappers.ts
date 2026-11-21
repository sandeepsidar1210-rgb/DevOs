import type { ProjectStatus as DbProjectStatus } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { ProjectStatus } from "../types";

export const projectStatusMap = enumMap<DbProjectStatus, ProjectStatus>({
  PLANNING: "Planning",
  IN_PROGRESS: "In progress",
  SHIPPING: "Shipping",
  PAUSED: "Paused",
});
