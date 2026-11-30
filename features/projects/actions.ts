"use server";

import { refresh } from "next/cache";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, isUniqueViolation, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { isString } from "@/lib/guards";
import { projectStatusMap } from "./data/mappers";
import { planTaskSync } from "./lib/task-sync";
import { parseProjectFormValues, validateProject, type ProjectErrors } from "./lib/validation";

/**
 * Project mutations. Each action:
 *  1. resolves the current user on the server (never trusts a userId from the client),
 *  2. checks the shape of its input, then validates it with the same rules the form uses,
 *  3. scopes every query to that user,
 *  4. calls `refresh()` so the page re-renders with fresh data.
 */

const duplicateName: ActionResult<ProjectErrors> = { ok: false, fieldErrors: { name: "You already have a project with this name." } };

async function otherProjectNames(userId: string, exceptId?: string): Promise<string[]> {
  const rows = await getDb().project.findMany({ where: { userId, NOT: exceptId ? { id: exceptId } : undefined }, select: { name: true } });
  return rows.map((r) => r.name);
}

export async function createProjectAction(raw: unknown): Promise<ActionResult<ProjectErrors>> {
  const values = parseProjectFormValues(raw);
  if (!values) return invalidInput;
  const userId = await getCurrentUserId();

  const result = validateProject(values, await otherProjectNames(userId));
  if (!result.ok) return { ok: false, fieldErrors: result.errors };
  const input = result.data;
  const now = new Date();

  try {
    await getDb().project.create({
      data: {
        userId,
        name: input.name,
        description: input.description,
        status: projectStatusMap.toDb(input.status),
        stack: input.stack,
        tasks: {
          create: input.tasks.map((t, position) => ({ title: t.title, done: t.done, position, completedAt: t.done ? now : null })),
        },
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return duplicateName;
    return unexpected(error, "createProject");
  }

  refresh();
  return { ok: true };
}

export async function updateProjectAction(id: unknown, raw: unknown): Promise<ActionResult<ProjectErrors>> {
  const values = parseProjectFormValues(raw);
  if (!isString(id) || !values) return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  const existing = await db.project.findFirst({
    where: { id, userId },
    select: { id: true, tasks: { select: { id: true, done: true, completedAt: true } } },
  });
  if (!existing) return notFound;

  const result = validateProject(values, await otherProjectNames(userId, id));
  if (!result.ok) return { ok: false, fieldErrors: result.errors };
  const input = result.data;
  const plan = planTaskSync(existing.tasks, input.tasks, new Date());

  try {
    // All-or-nothing: either the project and all its tasks change, or nothing does.
    await db.$transaction([
      db.project.update({
        where: { id },
        data: { name: input.name, description: input.description, status: projectStatusMap.toDb(input.status), stack: input.stack },
      }),
      db.projectTask.deleteMany({ where: { projectId: id, id: { in: plan.deleteIds } } }),
      ...plan.update.map(({ id: taskId, ...data }) => db.projectTask.update({ where: { id: taskId, projectId: id }, data })),
      db.projectTask.createMany({ data: plan.create.map((t) => ({ ...t, projectId: id })) }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) return duplicateName;
    return unexpected(error, "updateProject");
  }

  refresh();
  return { ok: true };
}

export async function deleteProjectAction(id: unknown): Promise<ActionResult> {
  if (!isString(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    // deleteMany + userId filter = can only ever delete your own project. Tasks cascade.
    const { count } = await getDb().project.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteProject");
  }
  refresh();
  return { ok: true };
}

/**
 * Mark a task done (`done: true`) or not done. The client sends the state it
 * wants, not "flip it": repeating a request is harmless and two quick clicks
 * can't cancel each other out. Only a task not already in that state changes,
 * so a repeated "done" keeps the original `completedAt`.
 */
export async function setTaskDoneAction(projectId: unknown, taskId: unknown, done: unknown): Promise<ActionResult> {
  if (!isString(projectId) || !isString(taskId) || typeof done !== "boolean") return invalidInput;
  const userId = await getCurrentUserId();
  const db = getDb();

  const task = await db.projectTask.findFirst({ where: { id: taskId, project: { id: projectId, userId } }, select: { id: true } });
  if (!task) return notFound;

  try {
    await db.$transaction([
      db.projectTask.updateMany({ where: { id: taskId, projectId, done: !done }, data: { done, completedAt: done ? new Date() : null } }),
      // Touch the project so it moves to the top of "recently updated" (scoped to the owner).
      db.project.updateMany({ where: { id: projectId, userId }, data: { updatedAt: new Date() } }),
    ]);
  } catch (error) {
    return unexpected(error, "setTaskDone");
  }
  refresh();
  return { ok: true };
}
