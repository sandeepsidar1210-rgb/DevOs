"use server";

import { refresh } from "next/cache";
import { forgetGitHub, syncGitHub } from "./service";
import { isId } from "@/lib/validation/fields";
import { getCurrentUserId } from "@/lib/server/current-user";
import { invalidInput, notFound, type ActionResult } from "@/lib/server/action-result";
import { Refuse, runSerializable } from "@/lib/server/transactions";

export async function syncGitHubAction(): Promise<ActionResult> {
  const result = await syncGitHub(await getCurrentUserId());
  if (result.ok) refresh();
  return result;
}

export async function forgetGitHubDataAction(): Promise<ActionResult> {
  const result = await forgetGitHub(await getCurrentUserId());
  if (result.ok) refresh();
  return result;
}

/** Link one of the user's projects to one of their own synced repositories (or null to unlink). */
export async function linkRepositoryAction(projectId: unknown, repositoryId: unknown): Promise<ActionResult> {
  if (!isId(projectId) || (repositoryId !== null && !isId(repositoryId))) return invalidInput;
  const userId = await getCurrentUserId();
  const result = await runSerializable("linkRepository", async (tx) => {
    if (repositoryId && !(await tx.repository.findFirst({ where: { id: repositoryId, account: { userId } }, select: { id: true } }))) {
      throw new Refuse({ ok: false, message: "Pick one of your repositories." });
    }
    const { count } = await tx.project.updateMany({ where: { id: projectId, userId }, data: { repositoryId } });
    if (count === 0) throw new Refuse(notFound);
  });
  if (result.ok) refresh();
  return result;
}
