"use server";

import { refresh } from "next/cache";
import type { Prisma } from "@/lib/generated/prisma/client";
import { isId } from "@/lib/validation/fields";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { evidenceInputSchema, GROWTH_LIMITS, learningGoalInputSchema } from "./lib/growth";

/**
 * Skill evidence and learning goals (M6). The database doesn't scope the
 * links (skill, project, problem) by user, so ownership is checked HERE, in
 * the same transaction as the write.
 */

async function assertOwnSkill(tx: Prisma.TransactionClient, userId: string, id: string) {
  if (!(await tx.skill.findFirst({ where: { id, userId }, select: { id: true } }))) throw new Refuse({ ok: false, fieldErrors: { skillId: "Pick one of your skills." } });
}

export async function addEvidenceAction(skillId: unknown, raw: unknown): Promise<ActionResult> {
  if (!isId(skillId)) return invalidInput;
  const parsed = evidenceInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const { projectId, userProblemId } = parsed.data;

  const result = await runSerializable("addEvidence", async (tx) => {
    if (!(await tx.skill.findFirst({ where: { id: skillId, userId }, select: { id: true } }))) throw new Refuse(notFound);
    if (projectId && !(await tx.project.findFirst({ where: { id: projectId, userId }, select: { id: true } }))) {
      throw new Refuse({ ok: false, fieldErrors: { projectId: "Pick one of your projects." } });
    }
    if (userProblemId && !(await tx.dsaUserProblem.findFirst({ where: { id: userProblemId, userId }, select: { id: true } }))) {
      throw new Refuse({ ok: false, fieldErrors: { userProblemId: "Pick one of your problems." } });
    }
    if ((await tx.skillEvidence.count({ where: { skillId } })) >= GROWTH_LIMITS.evidencePerSkill) {
      throw new Refuse({ ok: false, message: `A skill can have up to ${GROWTH_LIMITS.evidencePerSkill} pieces of evidence.` });
    }
    await tx.skillEvidence.create({ data: { ...parsed.data, skillId, userId } });
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteEvidenceAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    const { count } = await getDb().skillEvidence.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteEvidence");
  }
  refresh();
  return { ok: true };
}

/** Add (`id` null) or edit a learning goal. */
export async function saveLearningGoalAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (id !== null && !isId(id)) return invalidInput;
  const parsed = learningGoalInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();

  const result = await runSerializable("saveLearningGoal", async (tx) => {
    if (parsed.data.skillId) await assertOwnSkill(tx, userId, parsed.data.skillId);
    if (id !== null) {
      const { count } = await tx.learningGoal.updateMany({ where: { id, userId }, data: parsed.data });
      if (count === 0) throw new Refuse(notFound);
      return;
    }
    if ((await tx.learningGoal.count({ where: { userId } })) >= GROWTH_LIMITS.learningGoals) {
      throw new Refuse({ ok: false, message: `You can keep up to ${GROWTH_LIMITS.learningGoals} learning goals.` });
    }
    await tx.learningGoal.create({ data: { ...parsed.data, userId } });
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteLearningGoalAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  try {
    const { count } = await getDb().learningGoal.deleteMany({ where: { id, userId } });
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, "deleteLearningGoal");
  }
  refresh();
  return { ok: true };
}
