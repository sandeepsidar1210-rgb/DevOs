import { describe, expect, it } from "vitest";
import type { Project } from "../types";
import { createProject, deleteProject, searchProjects, sortByRecent, toggleTask, updateProject } from "./mutations";
import { parseProject, parseProjects, parseStack, validateProject, type ProjectFormValues } from "./validation";

const base: Project = {
  id: "p1",
  name: "DevOS",
  description: "Command center",
  status: "In progress",
  stack: ["Next.js", "Prisma"],
  tasks: [{ id: "t1", title: "Schema", done: false }],
  updatedAt: "2026-11-20T10:00:00.000Z",
};

const form = (overrides: Partial<ProjectFormValues> = {}): ProjectFormValues => ({
  name: "New app",
  description: "",
  status: "Planning",
  stack: "",
  tasks: [],
  ...overrides,
});

describe("parseStack", () => {
  it("trims, drops empties and de-duplicates case-insensitively", () => {
    expect(parseStack(" React, , node.js,react ,Node.js")).toEqual(["React", "node.js"]);
  });
});

describe("validateProject", () => {
  it("accepts valid input and cleans it", () => {
    const result = validateProject(
      form({ name: "  Blog  ", stack: "Astro, MDX", tasks: [{ id: "a", title: "  Draft ", done: false }, { id: "b", title: "  ", done: false }] }),
      [],
    );
    expect(result).toEqual({
      ok: true,
      data: { name: "Blog", description: "", status: "Planning", stack: ["Astro", "MDX"], tasks: [{ id: "a", title: "Draft", done: false }] },
    });
  });

  it("requires a name", () => {
    const result = validateProject(form({ name: "   " }), []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toMatch(/required/);
  });

  it("rejects duplicate names case-insensitively", () => {
    const result = validateProject(form({ name: "devos" }), ["DevOS"]);
    expect(result.ok).toBe(false);
  });

  it("enforces length limits", () => {
    expect(validateProject(form({ name: "x".repeat(61) }), []).ok).toBe(false);
    expect(validateProject(form({ description: "x".repeat(161) }), []).ok).toBe(false);
    expect(validateProject(form({ stack: Array.from({ length: 9 }, (_, i) => `t${i}`).join(",") }), []).ok).toBe(false);
  });

  it("rejects an unknown status (e.g. tampered form data)", () => {
    expect(validateProject(form({ status: "Done" as never }), []).ok).toBe(false);
  });
});

describe("parseProject (untrusted storage data)", () => {
  it("accepts a valid project", () => expect(parseProject(base)).toEqual(base));
  it("rejects wrong shapes", () => {
    expect(parseProject({ ...base, status: "Weird" })).toBeNull();
    expect(parseProject({ ...base, tasks: [{ id: "t", title: 1, done: false }] })).toBeNull();
    expect(parseProject(null)).toBeNull();
    expect(parseProjects([base, { nope: true }])).toBeNull();
  });
});

describe("mutations", () => {
  const input = { name: "X", description: "", status: "Planning" as const, stack: [], tasks: [] };

  it("creates at the front with id and timestamp", () => {
    const list = createProject([base], input, "p2", "2026-11-21T00:00:00.000Z");
    expect(list[0]).toMatchObject({ id: "p2", name: "X", updatedAt: "2026-11-21T00:00:00.000Z" });
    expect(list).toHaveLength(2);
  });

  it("updates only the matching project and bumps updatedAt", () => {
    const list = updateProject([base], "p1", { ...input, name: "Renamed" }, "2026-11-21T00:00:00.000Z");
    expect(list[0]).toMatchObject({ id: "p1", name: "Renamed", updatedAt: "2026-11-21T00:00:00.000Z" });
  });

  it("deletes by id without mutating the input", () => {
    const original = [base];
    expect(deleteProject(original, "p1")).toEqual([]);
    expect(original).toHaveLength(1);
  });

  it("toggles a task", () => {
    const list = toggleTask([base], "p1", "t1", "2026-11-21T00:00:00.000Z");
    expect(list[0].tasks[0].done).toBe(true);
    expect(base.tasks[0].done).toBe(false);
  });

  it("sorts by most recent and searches name/description/stack", () => {
    const newer = { ...base, id: "p2", name: "Blog", description: "Personal writing", stack: ["Astro"], updatedAt: "2026-11-21T00:00:00.000Z" };
    expect(sortByRecent([base, newer]).map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(searchProjects([base, newer], "astro").map((p) => p.id)).toEqual(["p2"]);
    expect(searchProjects([base, newer], "command").map((p) => p.id)).toEqual(["p1"]);
    expect(searchProjects([base, newer], "  ")).toHaveLength(2);
  });
});
