import { describe, expect, it } from "vitest";
import { gitTree, scan, suggestions } from "./scan";

const empty = { groups: [], summary: "" };
const blob = (path: string, n: number, size = 40) => ({
  path, size, mode: "100644", type: "blob", sha: n.toString(16).padStart(40, "0"),
});
describe("Git tree review", () => {
  it("groups language variants and excludes zero-byte files, links, unrelated metadata and hidden directories", () => {
    const data = scan(empty, [
      blob("validanagram.cpp", 1), blob("validanagram.c", 2), blob("twosum.cpp", 3, 0),
      blob("uglynumber.c", 4, 0), blob("twosum.c", 5), blob(".config/private.py", 6),
      blob("README.md", 7), { ...blob("linked.cpp", 8), mode: "120000" },
      blob("2215-find-the-difference-of-two-arrays/2215-find-the-difference-of-two-arrays.cpp", 9),
    ]);
    const items = suggestions(data, ["two-sum", "valid-anagram"], []);
    expect(items.map(i => i.title)).toEqual(["find the difference of two arrays", "Two Sum", "Valid Anagram"]);
    expect(items[2]).toMatchObject({ languages: ["C++", "C"], difficulty: null, match: "Catalog", solved: false });
    expect(data.summary).toContain("2 empty");
  });
  it("flags collisions, multiple slugs, same-language copies and identical blobs", () => {
    const data = scan(empty, [blob("fooBar.c", 1), blob("a/abc.c", 2), blob("b/abc.c", 3), blob("copy.cpp", 1), blob("oneTwo.sql", 4)]);
    const items = suggestions(data, ["one-two", "onetwo"], []);
    expect(items.every(i => i.match === "Ambiguous")).toBe(true);
  });
  it("warns about one-letter spelling conflicts without merging distinct problems", () => {
    const data = scan(empty, [blob("validparantheses.c", 1), blob("validparanthesis.c", 2),
      blob("longproblem1.c", 3), blob("longproblem2.c", 4)]);
    const items = suggestions(data, [], []);
    expect(items.map(i => i.match)).toEqual(["Filename", "Filename", "Ambiguous", "Ambiguous"]);
  });
  it("preserves decisions through exact moves, edits and extra language variants", () => {
    const initial = scan(empty, [blob("abc.c", 1), blob("def.c", 2), blob("old.sql", 9)]);
    initial.groups[0].decision = "recorded";
    initial.groups[1].decision = "skipped";
    const next = scan(initial, [blob("renamed.c", 1), blob("def.c", 3), blob("def.cpp", 4), blob("new.cpp", 8)]);
    expect(next.summary).toBe("2 new · 1 modified · 1 renamed · 1 removed · 1 grouped · 0 empty");
    expect(next.groups.map(g => g.decision)).toEqual(["skipped", "pending", "recorded"]);
    expect(scan(next, [blob("def.c", 3), blob("def.cpp", 4), blob("new.cpp", 8), blob("renamed.c", 1)]).groups).toEqual(next.groups);
  });
  it("refuses incomplete trees and duplicate paths before replacing a checkpoint", () => {
    const file = blob("test.c", 5);
    for (const tree of [{ truncated: true, tree: [] }, { truncated: false, tree: [file, file] },
      { truncated: false, tree: [{ ...file, size: undefined }] }, { truncated: false, tree: [{ ...file, sha: "bad" }] }]) {
      expect(gitTree.safeParse(tree).success).toBe(false);
    }
  });
});
