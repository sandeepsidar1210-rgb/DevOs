import "server-only";
import { practiceChange, type PracticeChange } from "@/shared/practice";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { invalidInput, notFound, saveFailed, type ActionResult } from "@/lib/server/action-result";
import { staleEdit } from "@/lib/server/daily-write";
import { GitHubError } from "@/features/github/data/client";
import { ownedSource, readPersonalFile } from "./data/personal-file";
import { reconcile } from "./reconcile";

const platform = "LEETCODE" as const;
const fail = (status: number, message: string) => ({ ok: false as const, status, message });
const cooldown = 60_000;
type Sync = Extract<PracticeChange, { op: "sync" }>;

async function sync(userId: string, input: Sync) {
  const db = getDb();
  const profile = await db.dsaProfile.findFirst({ where: { userId, platform, id: input.profileId } });
  if (!profile) return notFound;
  const failure = async (status: number, message: string) => {
    await db.dsaSync.create({ data: { userId, platform, message, success: false } });
    return fail(status, message);
  };
  let remote: Awaited<ReturnType<typeof readPersonalFile>> | undefined;
  if (!input.file) {
    if (!profile.repositoryId) return failure(422, "Paste a personal file or connect a repository.");
    if (profile.lastRemote && Date.now() - profile.lastRemote.getTime() < cooldown)
      return fail(429, "Showing your saved result. Wait a minute before refreshing the file.");
    try {
      remote = await readPersonalFile(userId, profile.repositoryId);
    } catch (err) {
      return err instanceof GitHubError
        ? failure(err.status, err.userMessage)
        : failure(502, "Unable to read your GitHub file. Check the connection and retry.");
    }
  }
  const file = input.file ?? remote?.file;
  if (!file || file.username.toLowerCase() !== profile.username.toLowerCase())
    return failure(409, "The file username differs from the connected profile. Check the file first.");
  const clock = await getUserToday(userId);
  const result = await runSerializable("syncDsa", async (tx) => {
    const current = await tx.dsaProfile.findFirst({ where: { userId, platform, id: profile.id } });
    if (!current || current.lastSuccess?.getTime() !== profile.lastSuccess?.getTime())
      throw new Refuse({ ok: false, message: "The profile changed during sync. Refresh and try again." });
    if (remote) {
      const { link } = remote;
      const account = await tx.account.findFirst({
        where: { id: link.rowId, userId, providerId: "github", accountId: link.githubId },
        select: { id: true },
      });
      const repo = await tx.repository.findFirst({
        where: { id: profile.repositoryId!, account: { userId, githubId: link.githubId } },
        select: { id: true },
      });
      if (!account || !repo)
        throw new Refuse({ ok: false, message: "Your GitHub source changed. Reconnect it and retry." });
    }
    const message = await reconcile(tx, userId, file, input.resolution, clock, !!remote);
    const now = new Date();
    await tx.dsaProfile.update({
      where: { id: profile.id, userId },
      data: { lastSuccess: now, ...(remote ? { lastRemote: now } : {}) },
    });
    await tx.dsaSync.create({ data: { userId, platform, message, success: true } });
  }, 60_000); // A batch may match up to 50 manual attempts over a remote database connection.
  if (!result.ok) return failure(result === saveFailed ? 500 : 409, result.message ?? "Check the file and retry.");
  return result;
}

export async function changePractice(userId: string, raw: unknown): Promise<ActionResult & { status?: number }> {
  const parsed = practiceChange.safeParse(raw);
  if (!parsed.success) return invalidInput;
  const input = parsed.data;
  const db = getDb();
  if (input.op === "journal") {
    const result = await db.dsaUserProblem.updateMany({
      where: { userId, id: input.id, ...input.before },
      data: input.data,
    });
    if (result.count) return { ok: true };
    return (await db.dsaUserProblem.findFirst({ where: { userId, id: input.id }, select: { id: true } }))
      ? staleEdit
      : notFound;
  }
  const limit = await consumeRateLimit(input.op === "sync" ? "dsaSync" : "dsaProfile", userId);
  if (!limit.allowed) return fail(429, rateLimitedMessage(limit.retryAfter));
  if (input.op === "sync") return sync(userId, input);
  if (input.op === "disconnect") {
    const result = await db.dsaProfile.deleteMany({ where: { userId, platform, id: input.profileId } });
    return result.count ? { ok: true } : notFound;
  }
  if (input.repositoryId && !(await ownedSource(userId, input.repositoryId))) return notFound;
  const result = await db.dsaProfile.createMany({
    data: [{ userId, platform, username: input.username, repositoryId: input.repositoryId }],
    skipDuplicates: true,
  });
  return result.count ? { ok: true } : fail(409, "A profile is already connected. Refresh before switching.");
}
