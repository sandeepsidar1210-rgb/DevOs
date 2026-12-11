"use server";

import { refresh } from "next/cache";
import { fromDateKey } from "@/lib/dates";
import { isId } from "@/lib/validation/fields";
import { fieldErrors } from "@/lib/validation/zod";
import { getCurrentUserId } from "@/lib/server/current-user";
import { getDb } from "@/lib/server/db";
import { invalidInput, notFound, unexpected, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { outcomeMap, prepAreaMap, stageMap } from "./data/mappers";
import { applicationInputSchema, INTERNSHIP_LIMITS, prepInputSchema, roundInputSchema, stageSchema } from "./lib/validation";

/**
 * Applications, interview rounds and the prep checklist (M6). Input is
 * validated with Zod, the user comes from the session only, and every write is
 * scoped to them (rounds through their application), so another user's id is
 * simply "not found".
 */

const full = (what: string, max: number) => new Refuse({ ok: false, message: `You can keep up to ${max} ${what}.` });

/** Run a scoped updateMany/deleteMany; zero rows means it isn't the user's. */
async function writeOne(context: string, write: () => Promise<{ count: number }>): Promise<ActionResult> {
  try {
    const { count } = await write();
    if (count === 0) return notFound;
  } catch (error) {
    return unexpected(error, context);
  }
  refresh();
  return { ok: true };
}

// ─── Applications ───────────────────────────────────────────────────────────

/** Create (`id` null) or edit an application. */
export async function saveApplicationAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (id !== null && !isId(id)) return invalidInput;
  const parsed = applicationInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const data = { ...parsed.data, stage: stageMap.toDb(parsed.data.stage) };

  if (id !== null) return writeOne("updateApplication", () => getDb().application.updateMany({ where: { id, userId }, data }));
  const result = await runSerializable("createApplication", async (tx) => {
    if ((await tx.application.count({ where: { userId } })) >= INTERNSHIP_LIMITS.applications) throw full("applications", INTERNSHIP_LIMITS.applications);
    await tx.application.create({ data: { ...data, userId } });
  });
  if (result.ok) refresh();
  return result;
}

export async function moveApplicationAction(id: unknown, rawStage: unknown): Promise<ActionResult> {
  const stage = stageSchema.safeParse(rawStage);
  if (!isId(id) || !stage.success) return invalidInput;
  const userId = await getCurrentUserId();
  return writeOne("moveApplication", () => getDb().application.updateMany({ where: { id, userId }, data: { stage: stageMap.toDb(stage.data) } }));
}

export async function deleteApplicationAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  return writeOne("deleteApplication", () => getDb().application.deleteMany({ where: { id, userId } }));
}

// ─── Interview rounds ───────────────────────────────────────────────────────

/** Add (`id` null) or edit a round of one of the user's applications. */
export async function saveRoundAction(applicationId: unknown, id: unknown, raw: unknown): Promise<ActionResult> {
  if (!isId(applicationId) || (id !== null && !isId(id))) return invalidInput;
  const parsed = roundInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const { date, outcome, ...rest } = parsed.data;
  const data = { ...rest, date: date ? fromDateKey(date) : null, outcome: outcomeMap.toDb(outcome) };

  if (id !== null) {
    return writeOne("updateRound", () => getDb().interviewRound.updateMany({ where: { id, applicationId, application: { userId } }, data }));
  }
  const result = await runSerializable("createRound", async (tx) => {
    const application = await tx.application.findFirst({ where: { id: applicationId, userId }, select: { _count: { select: { rounds: true } } } });
    if (!application) throw new Refuse(notFound);
    if (application._count.rounds >= INTERNSHIP_LIMITS.roundsPerApplication) throw full("rounds per application", INTERNSHIP_LIMITS.roundsPerApplication);
    await tx.interviewRound.create({ data: { ...data, applicationId } });
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteRoundAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  return writeOne("deleteRound", () => getDb().interviewRound.deleteMany({ where: { id, application: { userId } } }));
}

// ─── Prep checklist ─────────────────────────────────────────────────────────

/** Add (`id` null) or edit a checklist item. */
export async function savePrepItemAction(id: unknown, raw: unknown): Promise<ActionResult> {
  if (id !== null && !isId(id)) return invalidInput;
  const parsed = prepInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const userId = await getCurrentUserId();
  const data = { title: parsed.data.title, area: prepAreaMap.toDb(parsed.data.area) };

  if (id !== null) return writeOne("updatePrepItem", () => getDb().prepItem.updateMany({ where: { id, userId }, data }));
  const result = await runSerializable("createPrepItem", async (tx) => {
    const { _count, _max } = await tx.prepItem.aggregate({ where: { userId }, _count: true, _max: { position: true } });
    if (_count >= INTERNSHIP_LIMITS.prepItems) throw full("checklist items", INTERNSHIP_LIMITS.prepItems);
    await tx.prepItem.create({ data: { ...data, userId, position: (_max.position ?? -1) + 1 } });
  });
  if (result.ok) refresh();
  return result;
}

/** The client sends the state it wants, so repeats are harmless. */
export async function setPrepDoneAction(id: unknown, done: unknown): Promise<ActionResult> {
  if (!isId(id) || typeof done !== "boolean") return invalidInput;
  const userId = await getCurrentUserId();
  return writeOne("setPrepDone", () => getDb().prepItem.updateMany({ where: { id, userId }, data: { done } }));
}

export async function deletePrepItemAction(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return invalidInput;
  const userId = await getCurrentUserId();
  return writeOne("deletePrepItem", () => getDb().prepItem.deleteMany({ where: { id, userId } }));
}
