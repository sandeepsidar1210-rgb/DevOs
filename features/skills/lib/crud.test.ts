import { describe, expect, it } from "vitest";
import type { UserSkill } from "../types";
import { averageLevel, createSkill, deleteSkill, setSkillLevel, targetProgress, updateSkill } from "./skills";
import { parseSkill, validateSkill } from "./validation";

const ts: UserSkill = { id: "s1", name: "TypeScript", category: "Languages", level: 3, target: 4 };

describe("validateSkill", () => {
  it("accepts and trims valid input", () => {
    expect(validateSkill({ name: "  Go ", category: "Languages", level: 1, target: 3 }, [])).toEqual({
      ok: true,
      data: { name: "Go", category: "Languages", level: 1, target: 3 },
    });
  });
  it("requires a unique name", () => {
    expect(validateSkill({ ...ts, name: "" }, []).ok).toBe(false);
    expect(validateSkill({ ...ts, name: "typescript" }, ["TypeScript"]).ok).toBe(false);
  });
  it("rejects out-of-range levels and unknown categories", () => {
    expect(validateSkill({ ...ts, name: "Go", level: 6 as never }, []).ok).toBe(false);
    expect(validateSkill({ ...ts, name: "Go", category: "Cooking" as never }, []).ok).toBe(false);
  });
  it("allows a target below the current level", () => {
    expect(validateSkill({ ...ts, name: "Go", level: 4, target: 2 }, []).ok).toBe(true);
  });
});

describe("parseSkill", () => {
  it("validates stored data", () => {
    expect(parseSkill(ts)).toEqual(ts);
    expect(parseSkill({ ...ts, level: 0 })).toBeNull();
    expect(parseSkill({ ...ts, id: 3 })).toBeNull();
  });
});

describe("mutations", () => {
  it("creates, updates, levels and deletes without mutating input", () => {
    const created = createSkill([ts], { name: "Go", category: "Languages", level: 1, target: 3 }, "s2");
    expect(created.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(updateSkill(created, "s2", { name: "Golang", category: "Languages", level: 2, target: 3 })[1].name).toBe("Golang");
    expect(setSkillLevel([ts], "s1", 5)[0].level).toBe(5);
    expect(ts.level).toBe(3);
    expect(deleteSkill(created, "s1").map((s) => s.id)).toEqual(["s2"]);
  });
});

describe("progress", () => {
  it("caps each skill at its target so surplus can't hide gaps", () => {
    // earned = min(3,4) + min(5,2) = 3 + 2 = 5; targeted = 4 + 2 = 6 → 83%
    expect(targetProgress([ts, { ...ts, id: "s2", level: 5, target: 2 }])).toBe(83);
  });
  it("moves when a level changes", () => {
    expect(targetProgress([ts])).toBe(75);
    expect(targetProgress(setSkillLevel([ts], "s1", 4))).toBe(100);
  });
  it("handles empty lists", () => {
    expect(targetProgress([])).toBe(0);
    expect(averageLevel([])).toBe(0);
  });
});
