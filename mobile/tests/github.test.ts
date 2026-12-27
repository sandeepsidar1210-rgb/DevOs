import test from "node:test";
import assert from "node:assert/strict";
import { filterRepositories, repositoryLanguages } from "../../shared/repositories.ts";
import { githubFeed, githubSnapshot, type Repository } from "../../shared/github.ts";

const base: Repository = {
  id: "1", name: "Trees", fullName: "octo/Trees", description: "Graph algorithms",
  primaryLanguage: "Rust", languages: [], stars: 1, pushedAt: null, url: "https://github.com/octo/Trees",
  isFork: false, isArchived: false,
};
const repos = [base, { ...base, id: "2", isFork: true, primaryLanguage: "C" },
  { ...base, id: "3", isArchived: true, primaryLanguage: null }];

test("search combines repository state, language and normalized text", () => {
  assert.deepEqual(repositoryLanguages(repos), ["C", "Rust"]);
  assert.deepEqual(filterRepositories(repos, " GRAPH ", "Original", "Rust"), [base]);
  assert.deepEqual(filterRepositories(repos, "trees", "Forks", ""), [repos[1]]);
  assert.deepEqual(filterRepositories(repos, "", "Archived", ""), [repos[2]]);
  assert.deepEqual(filterRepositories(repos, "", "Forks", "Rust"), []);
});

test("GitHub links only open on the expected HTTPS host", () => {
  const item = { title: "Fix", kind: "Issue", repository: "octo/Trees", state: "OPEN", at: "2026-12-12T00:00:00Z" };
  assert.equal(githubFeed.safeParse([{ ...item, url: base.url }]).success, true);
  for (const url of ["http://github.com/o", "https://github.com.fake.example/", "https://example.org/", "javascript:alert(1)"])
    assert.equal(githubFeed.safeParse([{ ...item, url }]).success, false);
});

test("disconnected snapshots have no provider credentials", () => {
  const state = { today: "2026-12-01", timeZone: "UTC", enabled: true, accountId: null, canDisconnect: false, data: null };
  assert.deepEqual(githubSnapshot.parse({ ...state, accessToken: "redacted" }), state);
});
