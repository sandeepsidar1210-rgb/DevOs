import { newId } from "@/lib/guards";
import { createLocalStore } from "@/lib/local-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLocalStore } from "@/hooks/use-local-store";
import { sampleSkills } from "../data/sample-data";
import { createSkill, deleteSkill, setSkillLevel, updateSkill } from "../lib/skills";
import { parseSkills, type SkillInput } from "../lib/validation";
import type { SkillLevel, UserSkill } from "../types";

/** Skills persistence (client-only, TEMPORARY until Milestone 3). */
export const skillsStore = createLocalStore<UserSkill[]>({
  key: "devos:skills",
  version: 1,
  seed: sampleSkills,
  parse: parseSkills,
});

export const skillActions = {
  create: (input: SkillInput) => skillsStore.set((list) => createSkill(list, input, newId())),
  update: (id: string, input: SkillInput) => skillsStore.set((list) => updateSkill(list, id, input)),
  remove: (id: string) => skillsStore.set((list) => deleteSkill(list, id)),
  setLevel: (id: string, level: SkillLevel) => skillsStore.set((list) => setSkillLevel(list, id, level)),
  resetToSample: () => skillsStore.reset(),
};

/** Skills plus `ready`: false until stored data has been read (show a skeleton). */
export function useSkills(): { skills: UserSkill[]; ready: boolean } {
  return { skills: useLocalStore(skillsStore), ready: useHydrated() };
}
