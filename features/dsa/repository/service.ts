import "server-only";
import { getGitHubLink } from "@/features/github/data/queries";
import { rateLimitedMessage } from "@/lib/security/rate-limit-rules";
import { notFound, type ActionResult } from "@/lib/server/action-result";
import { staleEdit } from "@/lib/server/daily-write";
import { getDb } from "@/lib/server/db";
import { getUserToday } from "@/lib/server/preferences";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { Refuse, runSerializable } from "@/lib/server/transactions";
import { levels, repositoryView, type RepositoryChange } from "@/shared/repository";
import { difficultyMap } from "../data/mappers";
import { isLoggableDate, logProblemSchema } from "../lib/validation";
import { logProblemInTransaction } from "../service";
import { readRepository, repositoryConfig, RepositoryError, repositoryName } from "./github-app";
import { manifest, scan, suggestions, type Manifest } from "./scan";
import { recordChanges } from "./automatic";

const enabled = () => (process.env.DSA_GITHUB_WEBHOOK_SECRET?.length ?? 0) >= 32;
type Worker = { deliveryId: string; lease: string; accountId: string };

async function source(userId: string) {
  const link = await getGitHubLink(userId);
  if (!link) return null;
  const config = repositoryConfig(link.githubId);
  if (!config) return null;
  const account = { userId, providerId: "github", accountId: link.githubId, id: link.rowId };
  const row = await getDb().dsaRepository.findFirst({ where: { accountId: link.rowId, account } });
  if (row && row.repositoryId !== String(config.repoId)) return null;
  return { account, config, row };
}

export async function getRepository(userId: string) {
  const active = await source(userId);
  if (!active) return { available: false };
  const { row } = active;
  const data = row ? manifest.parse(row.manifest) : { groups: [], summary: "" };
  const db = getDb();
  // The catalog shares identity only. Never expose another user's details,
  // private difficulty, topics or attempts as problem metadata.
  const [catalog, mine] = data.groups.some(g => g.decision === "pending") ? await Promise.all([
    db.dsaProblem.findMany({ where: { platform: "LEETCODE" }, select: { slug: true } }),
    db.dsaUserProblem.findMany({
      where: { userId, problem: { platform: "LEETCODE" } },
      select: {
        title: true, difficulty: true, problem: { select: { slug: true } },
        attempts: { where: { outcome: { in: ["SOLVED", "SOLVED_WITH_HELP"] } }, select: { id: true }, take: 1 },
      },
    }),
  ]) : [[], []];
  const pending = suggestions(data, catalog.map(c => c.slug), mine.map(p => ({
    slug: p.problem.slug, title: p.title, difficulty: levels.find(level => level === difficultyMap.toUi(p.difficulty)) ?? null, solved: !!p.attempts.length,
  })));
  const latest = row && enabled() ? await db.dsaPush.findFirst({
    where: { accountId: row.accountId, state: { not: "done" } },
    orderBy: { createdAt: "desc" }, select: { state: true, updatedAt: true },
  }) : null;
  const automation = !enabled() ? "off" : !row ? "setup" : !latest ? "ready" :
    latest.state === "failed" || Date.now() - latest.updatedAt.getTime() > 180000 ? "failed" : "processing";
  return repositoryView.parse({
    automation,
    available: true, name: repositoryName, version: row?.version ?? null, lastSync: row?.lastSync.toISOString() ?? null,
    head: row?.head.slice(0, 10) ?? null, summary: data.summary, pending, reviewed: data.groups.length - pending.length,
  });
}

type Result = ActionResult & { status?: number };
export async function changeRepository(userId: string, input: RepositoryChange, worker?: Worker): Promise<Result> {
  const started = new Date();
  const active = await source(userId);
  if (!active) return notFound;
  const { row, account, config } = active;
  if (worker && (!enabled() || !row || worker.accountId !== account.id)) return notFound;
  if ((row?.version ?? null) !== input.version) return staleEdit;
  const accountId = account.id;
  const version = crypto.randomUUID();
  const history = { userId, platform: "LEETCODE" as const };
  let remote: { head: string; installationId: string; manifest: Manifest } | undefined;
  const data = row ? manifest.parse(row.manifest) : { groups: [], summary: "" };
  if (input.op === "scan") {
    if (!worker && row && Date.now() - row.lastSync.getTime() < 60_000)
      return { ok: false, status: 429, message: "Wait a minute before checking GitHub again." };
    const rate = await consumeRateLimit("dsaSync", userId);
    if (!rate.allowed) return { ok: false, status: 429, message: rateLimitedMessage(rate.retryAfter) };
    try {
      const { tree, head, installationId } = await readRepository(config, row?.head);
      if (worker && installationId !== row?.installationId)
        throw new RepositoryError(403, "Installation changed. Reconnect the repository.");
      remote = { head, installationId, manifest: tree ? scan(data, tree) : { ...data, summary: "No file changes" } };
    } catch (err) {
      const failure = err instanceof RepositoryError ? err : new RepositoryError(502, "Unsupported repository tree. Review filenames and limits.");
      await getDb().dsaSync.create({ data: { ...history, success: false, message: "Repository · " + failure.message } });
      return { ok: false, status: failure.status, message: failure.message };
    }
  }
  const today = input.op === "complete" || (remote && row && enabled()) ? (await getUserToday(userId)).today : null;

  // Never call GitHub from a retried transaction. Re-read both the linked
  // identity and revision before committing the checkpoint or a review.
  return runSerializable("dsaRepository", async tx => {
    const linked = await tx.account.findFirst({ where: account, select: { dsaRepository: { select: { version: true } } } });
    if (!linked) throw new Refuse(notFound);
    if ((linked.dsaRepository?.version ?? null) !== input.version) throw new Refuse(staleEdit);
    if (remote) {
      if (worker) {
        const done = await tx.dsaPush.updateMany({
          where: { ...worker, state: "processing" }, data: { state: "done", lease: null },
        });
        if (done.count !== 1) throw new Refuse(staleEdit);
      }
      // Re-fetch the authoritative main head on every retry. A stale event
      // can never roll back a newer tree or resurrect a disconnected account.
      const result = today && row && row.head !== remote.head
        ? await recordChanges(tx, userId, today, data, remote.manifest)
        : remote.manifest;
      if (row) await tx.dsaPush.updateMany({
        where: { accountId, state: "failed", createdAt: { lte: started } }, data: { state: "done" },
      });
      const update = { ...remote, manifest: result, repositoryId: String(config.repoId), lastSync: new Date(), version };
      await tx.dsaRepository.upsert({ where: { accountId }, create: { accountId, ...update }, update });
      await tx.dsaSync.create({ data: { ...history, message: "Repository · " + result.summary, success: true } });
      return;
    }
    if (input.op === "disconnect") {
      await tx.dsaRepository.delete({ where: { accountId } });
      return;
    }
    if (input.op === "scan") throw new Refuse(staleEdit);
    const item = data.groups.find(g => g.key === input.key && g.decision === "pending");
    if (!item) throw new Refuse(notFound);
    if (input.op === "complete") {
      if (!today || !isLoggableDate(input.date, today)) throw new Refuse({ ok: false, message: "Enter a valid solve date through today." });
      const result = logProblemSchema.safeParse({
        title: input.title, difficulty: input.difficulty, platform: "LeetCode", topics: [],
        date: input.date, timeMinutes: input.timeMinutes, outcome: "Solved",
      });
      if (!result.success) throw new Refuse({ ok: false, message: "Check the problem details." });
      await logProblemInTransaction(tx, userId, result.data, undefined, true);
    }
    const groups = data.groups.map(g => g === item
      ? { ...g, decision: input.op === "complete" ? "recorded" : "skipped" } : g);
    await tx.dsaRepository.update({ where: { accountId }, data: { version, manifest: { ...data, groups } } });
  });
}
