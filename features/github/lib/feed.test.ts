import { describe, expect, it } from "vitest";
import { parseActivity, RECENT, REPO_ACTIVITY } from "./feed";

const repo = { nameWithOwner: "dev/one", visibility: "PUBLIC" };
const item = { title: "Review", url: "https://github.com/dev/one/issues/1", updatedAt: "2026-12-01T08:00:00Z", state: "OPEN", repository: repo };
const project = { ...repo, defaultBranchRef: { target: { history: { nodes: [
  { messageHeadline: "Test", committedDate: "2026-12-02T08:00:00Z", abbreviatedOid: "abc", url: "https://github.com/dev/one/commit/abc" },
] } } } };
const changes = { issues: { nodes: [item, { ...item, title: "Hidden", repository: { ...repo, visibility: "PRIVATE" } }] },
  pullRequests: { nodes: [{ ...item, title: "Merge", url: "https://github.com/dev/one/pull/2" }] } };
const viewer = { databaseId: 42, login: "dev", ...changes, repositories: { nodes: [project] } };

describe("GitHub live activity", () => {
  it("merges public commits, PRs and issues in chronological order", () => {
    expect(parseActivity({ viewer }, "42").map(i => i.title)).toEqual(["Test", "Merge", "Review"]);
    expect(RECENT + REPO_ACTIVITY).not.toMatch(/mutation|accessToken/i);
  });
  it("refuses mismatched identities, repository changes and unsafe URLs", () => {
    const node = { ...project, ...changes, id: "repo", owner: { login: "dev" } };
    expect(parseActivity({ viewer, node }, "42", "repo")).toHaveLength(3);
    expect(() => parseActivity({ viewer }, "123")).toThrow();
    expect(() => parseActivity({ viewer, node }, "42", "other")).toThrow();
    expect(() => parseActivity({ viewer, node: { ...node, visibility: "PRIVATE" } }, "42", "repo")).toThrow();
    expect(() => parseActivity({ viewer: { ...viewer, issues: { nodes: [{ ...item, url: "https://elsewhere.example" }] } } }, "42")).toThrow();
  });
});
