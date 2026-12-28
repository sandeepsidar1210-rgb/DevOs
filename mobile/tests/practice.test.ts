import test from "node:test";
import assert from "node:assert/strict";
import { parseFile, practiceChange, profileLink } from "../../shared/practice.ts";

const entry = {
  id: "2345",
  problemId: "1",
  title: "Two Sum",
  slug: "two-sum",
  difficulty: "Easy",
  verdict: "Accepted",
  submittedAt: "2025-09-01T23:55:00+05:30",
};
const file = { version: 1, username: "sample", submissions: [entry] };
test("practice import validates timestamps, identifiers, versions and verdicts", () => {
  assert.deepEqual(parseFile(JSON.stringify(file)), file);
  for (const row of [
    { ...entry, id: "" },
    { ...entry, verdict: "Pending" },
    { ...entry, submittedAt: "2025-09-01" },
    { ...entry, slug: "../a" },
    { ...entry, cookie: "private" },
  ])
    assert.throws(() => parseFile(JSON.stringify({ ...file, submissions: [row] })));
  assert.throws(() => parseFile(JSON.stringify({ ...file, version: 2 })));
  assert.throws(() => parseFile(JSON.stringify({ ...file, submissions: Array(51).fill(entry) })));
});
test("profile links are fixed-origin and only accept declared fields", () => {
  const input = { op: "connect", username: "sample", repositoryId: null };
  assert.equal(profileLink(input.username), "https://leetcode.com/u/sample/");
  for (const extra of [{ password: "private" }, { username: "evil.example/" }, { userId: "other" }])
    assert.equal(practiceChange.safeParse({ ...input, ...extra }).success, false);
});
