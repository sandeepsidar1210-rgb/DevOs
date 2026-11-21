import type { UserSkill } from "../types";
import { sampleSkills } from "./sample-data";

/** Will query `UserSkill` joined with `Skill` in Milestone 3. */
export async function getSkills(): Promise<UserSkill[]> {
  return sampleSkills;
}
