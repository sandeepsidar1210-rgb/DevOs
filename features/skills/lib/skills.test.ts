import { describe, expect, it } from "vitest";
import type { UserSkill } from "../types";
import { focusSkills, groupByCategory, skillGap } from "./skills";

const skill = (id: string, level: UserSkill["level"], target: UserSkill["target"], category: UserSkill["category"] = "Tools"): UserSkill => ({
  id,
  name: id,
  category,
  level,
  target,
});

describe("skillGap", () => {
  it("is the distance to target, never negative", () => {
    expect(skillGap(skill("a", 2, 4))).toBe(2);
    expect(skillGap(skill("b", 5, 3))).toBe(0);
  });
});

describe("focusSkills", () => {
  const skills = [skill("git", 3, 4), skill("docker", 1, 3), skill("sql", 2, 4), skill("linux", 4, 4)];

  it("orders by gap, then lowest level, and drops skills already at target", () => {
    expect(focusSkills(skills).map((s) => s.id)).toEqual(["docker", "sql", "git"]);
  });
  it("respects the limit", () => expect(focusSkills(skills, 1)).toHaveLength(1));
});

describe("groupByCategory", () => {
  it("keeps canonical category order and omits empty categories", () => {
    const groups = groupByCategory([skill("git", 3, 4, "Tools"), skill("ts", 3, 4, "Languages")]);
    expect(groups.map((g) => g.category)).toEqual(["Languages", "Tools"]);
  });
});
