/**
 * Integration tests: the REAL project task Server Action against the TEST
 * database (Neon branch devos-test). Skipped without TEST_DATABASE_URL.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { setTaskDoneAction } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => session.userId,
  getCurrentUser: async () => null,
}));

// Each test makes several round-trips to a remote database; 5 s (the default) is too tight.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const testUrl = resolveTestDatabaseUrl();
const SCOPE = "projects";

describe.skipIf(!testUrl)("project tasks (integration, test database)", () => {
  let restoreEnv: () => void;
  let alice: string;
  let bob: string;
  let projectId: string;
  let taskId: string;
  const db = () => getDb();
  const task = () => db().projectTask.findUniqueOrThrow({ where: { id: taskId } });

  beforeAll(async () => {
    restoreEnv = useTestDatabase(testUrl!);
    await deleteTestUsers(db(), SCOPE);
    alice = await createTestUser(db(), SCOPE, "alice");
    bob = await createTestUser(db(), SCOPE, "bob");
    const project = await db().project.create({
      data: { userId: alice, name: "Integration project", description: "", status: "IN_PROGRESS", stack: [], tasks: { create: [{ title: "Write tests", position: 0 }] } },
      include: { tasks: true },
    });
    projectId = project.id;
    taskId = project.tasks[0].id;
  });

  afterAll(async () => {
    await deleteTestUsers(db(), SCOPE);
    await db().$disconnect();
    restoreEnv();
  });

  it("sets done idempotently: a repeat keeps completedAt and racing clicks agree", async () => {
    session.userId = alice;
    const before = (await db().project.findUniqueOrThrow({ where: { id: projectId } })).updatedAt;

    expect(await setTaskDoneAction(projectId, taskId, true)).toEqual({ ok: true });
    const first = await task();
    expect(first).toMatchObject({ done: true });
    expect(first.completedAt).not.toBeNull();
    expect((await db().project.findUniqueOrThrow({ where: { id: projectId } })).updatedAt.getTime()).toBeGreaterThan(before.getTime());

    expect(await setTaskDoneAction(projectId, taskId, true)).toEqual({ ok: true });
    expect((await task()).completedAt).toEqual(first.completedAt);

    await Promise.all([setTaskDoneAction(projectId, taskId, false), setTaskDoneAction(projectId, taskId, false)]);
    expect(await task()).toMatchObject({ done: false, completedAt: null });
  });

  it("refuses another user's task and malformed input", async () => {
    session.userId = bob;
    expect(await setTaskDoneAction(projectId, taskId, true)).toMatchObject({ ok: false });
    session.userId = alice;
    expect(await setTaskDoneAction(projectId, taskId, "true")).toMatchObject({ ok: false });
    expect(await setTaskDoneAction(projectId, "missing", true)).toMatchObject({ ok: false });
    expect(await task()).toMatchObject({ done: false });
  });
});
