/**
 * Authorization guard for Server Actions (M10). Every exported function of a
 * "use server" file is a public HTTP endpoint, so each one must look up the
 * signed-in user (getCurrentUserId / getCurrentUser) itself, or delegate to a
 * function in the same file that does. A new action without that check fails here.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["app", "features", "lib"];
const SKIP = new Set(["node_modules", "generated", ".next"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.includes(".test.") ? [path] : [];
  });
}

const actionFiles = ROOTS.flatMap(sourceFiles).filter((file) => /^\s*["']use server["']/.test(readFileSync(file, "utf8")));

/** Function name → body text, for top-level `export async function` / `async function` declarations. */
function functionBodies(source: string): Map<string, { exported: boolean; body: string }> {
  const result = new Map<string, { exported: boolean; body: string }>();
  const header = /^(export\s+)?async\s+function\s+(\w+)/gm;
  const starts = [...source.matchAll(header)];
  starts.forEach((match, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : source.length;
    result.set(match[2], { exported: Boolean(match[1]), body: source.slice(match.index, end) });
  });
  return result;
}

describe("Server Actions check the session", () => {
  it("finds the action files", () => {
    expect(actionFiles.length).toBeGreaterThanOrEqual(10);
  });

  it.each(actionFiles)("%s: every exported action authenticates", (file) => {
    const source = readFileSync(file, "utf8");
    expect(source).not.toMatch(/export\s+(const|let|var)\s+\w+\s*=/); // actions must be plain function declarations
    const fns = functionBodies(source);
    const checksSession = (name: string, seen = new Set<string>()): boolean => {
      const fn = fns.get(name);
      if (!fn || seen.has(name)) return false;
      seen.add(name);
      if (/getCurrentUser(Id)?\(\)/.test(fn.body)) return true;
      return [...fns.keys()].some((other) => other !== name && new RegExp(`\\b${other}\\(`).test(fn.body) && checksSession(other, seen));
    };
    const exported = [...fns].filter(([, fn]) => fn.exported).map(([name]) => name);
    expect(exported.length).toBeGreaterThan(0);
    expect(exported.filter((name) => !checksSession(name))).toEqual([]);
  });
});
