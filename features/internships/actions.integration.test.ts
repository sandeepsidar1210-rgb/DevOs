/**
 * Integration tests for M6 (internships, skill evidence, learning goals): the
 * REAL Server Actions against the TEST database. Same harness as
 * features/activity/actions.integration.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { addEvidenceAction, deleteEvidenceAction, deleteLearningGoalAction, saveLearningGoalAction } from "@/features/skills/growth-actions";
import { getSkillGrowth } from "@/features/skills/data/growth-queries";
import {
  deleteApplicationAction,
  deletePrepItemAction,
  deleteRoundAction,
  moveApplicationAction,
  saveApplicationAction,
  savePrepItemAction,
  saveRoundAction,
  setPrepDoneAction,
} from "./actions";
import { getApplications, getPrepItems } from "./data/get-internship-data";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({ getCurrentUserId: async () => session.userId, getCurrentUser: async () => null }));
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "msix";
const ok = { ok: true };
const refused = { ok: false };

describe.skipIf(!testUrl)("M6 actions (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  const as = (id: string) => (session.userId = id);
  const app = (extra: Record<string, unknown> = {}) => ({ company: "Acme", role: "Intern", location: "Remote", stage: "Applied", nextStep: "", url: "", notes: "", ...extra });
  const round = (extra: Record<string, unknown> = {}) => ({ title: "Tech 1", date: "2026-12-20", outcome: "Pending", notes: "", ...extra });

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(getDb(), SCOPE);
    alice = await createTestUser(getDb(), SCOPE, "alice");
    bob = await createTestUser(getDb(), SCOPE, "bob");
  });
  afterAll(async () => {
    await deleteTestUsers(getDb(), SCOPE);
    await getDb().$disconnect();
    restoreEnv();
  });

  it("applications and rounds: create, edit, move, delete; never another user's", async () => {
    as(alice);
    expect(await saveApplicationAction(null, app({ url: "https://acme.test/job", userId: bob }))).toEqual(ok);
    const [created] = await getApplications(alice);
    expect(created).toMatchObject({ company: "Acme", stage: "Applied", url: "https://acme.test/job", notes: null, rounds: [] });
    expect(await getApplications(bob)).toEqual([]);

    expect(await saveApplicationAction(created.id, app({ company: "Acme 2", url: "" }))).toEqual(ok);
    expect(await moveApplicationAction(created.id, "Interview")).toEqual(ok);
    expect(await saveRoundAction(created.id, null, round())).toEqual(ok);
    let [current] = await getApplications(alice);
    expect(current).toMatchObject({ company: "Acme 2", stage: "Interview", url: null, rounds: [{ title: "Tech 1", date: "2026-12-20", outcome: "Pending" }] });
    const roundId = current.rounds[0].id;

    as(bob);
    expect(await saveApplicationAction(created.id, app({ company: "Hacked" }))).toMatchObject(refused);
    expect(await moveApplicationAction(created.id, "Offer")).toMatchObject(refused);
    expect(await saveRoundAction(created.id, null, round())).toMatchObject(refused);
    expect(await saveRoundAction(created.id, roundId, round({ title: "Hacked" }))).toMatchObject(refused);
    expect(await deleteRoundAction(roundId)).toMatchObject(refused);
    expect(await deleteApplicationAction(created.id)).toMatchObject(refused);

    as(alice);
    [current] = await getApplications(alice);
    expect(current).toMatchObject({ company: "Acme 2", stage: "Interview", rounds: [{ title: "Tech 1" }] });
    expect(await saveRoundAction(created.id, roundId, round({ outcome: "Passed", date: "" }))).toEqual(ok);
    expect((await getApplications(alice))[0].rounds).toMatchObject([{ outcome: "Passed", date: null }]);
    expect(await deleteApplicationAction(created.id)).toEqual(ok);
    expect(await getDb().interviewRound.count({ where: { id: roundId } })).toBe(0); // cascades
  });

  it("refuses invalid input field by field", async () => {
    as(alice);
    expect(await saveApplicationAction(null, app({ company: " " }))).toMatchObject({ fieldErrors: { company: expect.any(String) } });
    expect(await saveApplicationAction(null, app({ stage: "Hired" }))).toMatchObject({ fieldErrors: { stage: expect.any(String) } });
    for (const url of ["javascript:alert(1)", "data:text/html,x", "acme.test", "https://u:p@acme.test"]) {
      expect(await saveApplicationAction(null, app({ url })), url).toMatchObject({ fieldErrors: { url: expect.any(String) } });
    }
    for (const garbage of [null, 1, []]) expect(await saveApplicationAction(null, garbage)).toMatchObject(refused);
    expect(await moveApplicationAction({}, "Offer")).toMatchObject(refused);
    expect(await getApplications(alice)).toEqual([]);
  });

  it("prep checklist: add, tick, edit, delete; never another user's", async () => {
    as(alice);
    expect(await savePrepItemAction(null, { title: "Resume", area: "Resume & profile" })).toEqual(ok);
    const [item] = await getPrepItems(alice);
    as(bob);
    expect(await setPrepDoneAction(item.id, true)).toMatchObject(refused);
    expect(await deletePrepItemAction(item.id)).toMatchObject(refused);
    as(alice);
    expect(await setPrepDoneAction(item.id, true)).toEqual(ok);
    expect(await savePrepItemAction(item.id, { title: "Resume v2", area: "DSA" })).toEqual(ok);
    expect(await getPrepItems(alice)).toMatchObject([{ title: "Resume v2", area: "DSA", done: true }]);
    expect(await deletePrepItemAction(item.id)).toEqual(ok);
  });

  it("evidence and learning goals only ever link the user's own records", async () => {
    const skillOf = async (userId: string) => (await getDb().skill.create({ data: { userId, name: "SQL", category: "BACKEND", level: 2, target: 4 } })).id;
    const projectOf = async (userId: string) => (await getDb().project.create({ data: { userId, name: "DB", stack: [] } })).id;
    const [aliceSkill, bobSkill, aliceProject, bobProject] = [await skillOf(alice), await skillOf(bob), await projectOf(alice), await projectOf(bob)];

    as(alice);
    expect(await addEvidenceAction(aliceSkill, { title: "Built it", projectId: aliceProject })).toEqual(ok);
    expect(await addEvidenceAction(aliceSkill, { title: "x", projectId: bobProject })).toMatchObject({ fieldErrors: { projectId: expect.any(String) } });
    expect(await addEvidenceAction(bobSkill, { title: "x" })).toMatchObject(refused);
    expect(await saveLearningGoalAction(null, { title: "Indexes", skillId: aliceSkill, progress: 20 })).toEqual(ok);
    expect(await saveLearningGoalAction(null, { title: "x", skillId: bobSkill, progress: 0 })).toMatchObject({ fieldErrors: { skillId: expect.any(String) } });
    expect(await saveLearningGoalAction(null, { title: "x", progress: 101 })).toMatchObject({ fieldErrors: { progress: expect.any(String) } });

    const growth = await getSkillGrowth(alice);
    expect(growth.evidence).toMatchObject([{ title: "Built it", source: { kind: "project", name: "DB" } }]);
    expect(growth.learningGoals).toMatchObject([{ title: "Indexes", progress: 20 }]);

    as(bob);
    expect(await deleteEvidenceAction(growth.evidence[0].id)).toMatchObject(refused);
    expect(await saveLearningGoalAction(growth.learningGoals[0].id, { title: "Hacked", progress: 0 })).toMatchObject(refused);
    expect(await deleteLearningGoalAction(growth.learningGoals[0].id)).toMatchObject(refused);

    // Deleting the project keeps the evidence; deleting the skill keeps the learning goal.
    await getDb().project.delete({ where: { id: aliceProject } });
    expect((await getSkillGrowth(alice)).evidence).toMatchObject([{ title: "Built it", source: null }]);
    await getDb().skill.delete({ where: { id: aliceSkill } });
    const after = await getSkillGrowth(alice);
    expect(after.evidence).toEqual([]);
    expect(after.learningGoals).toMatchObject([{ title: "Indexes", skillId: null }]);
  });
});
