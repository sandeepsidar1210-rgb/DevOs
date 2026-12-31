import { strict as assert } from "node:assert";
import test from "node:test";
import { syncFeedback, completion, repositoryChange, repositoryView, reviewDraft, type Candidate } from "../../shared/repository.ts";

const item: Candidate = { paths: ["twoSum.c"], key: "twosum", title: "Two Sum", difficulty: null,
  match: "Catalog", solved: false, languages: ["C"] };
const version = crypto.randomUUID();
test("a filename cannot prefill a verdict, date, duration or unknown difficulty", () => {
  const draft = reviewDraft(item);
  assert.equal(draft.difficulty, null);
  assert.equal(draft.date, "");
  assert.equal(completion(version, item, draft).success, false);
  const filled = { ...draft, date: "2026-04-01", minutes: "15", difficulty: "Easy" as const };
  const result = completion(version, item, filled);
  assert.equal(result.success, true);
  assert.equal(completion(version, item, { ...filled, minutes: "" }).success, false);
  assert.equal(completion(version, item, { ...filled, date: "2026-02-31" }).success, false);
  assert.equal(repositoryChange.safeParse({ ...result.data, verdict: "Accepted" }).success, false);
});
test("strict queue operations and unavailable response", () => {
  assert.deepEqual(repositoryView.parse({ available: false, pending: [item] }), { available: false });
  assert.ok(repositoryChange.safeParse({ op: "scan", version: null }).success);
  assert.ok(repositoryChange.safeParse({ op: "skip", key: item.key, version }).success);
  assert.ok(!repositoryChange.safeParse({ op: "skip", key: item.key }).success);
  assert.ok(!repositoryChange.safeParse({ op: "scan", version, userId: "another" }).success);
});

test("automatic sync status includes recovery guidance without a fake success", () => {
  assert.match(syncFeedback("processing"), /Processing/);
  assert.match(syncFeedback("failed"), /sync changes again/);
  assert.match(syncFeedback("ready"), /detection date/);
  assert.match(syncFeedback(undefined), /Manual/);
});
