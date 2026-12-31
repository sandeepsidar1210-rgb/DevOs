import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/server/db";
import { repositoryConfig, repositoryName } from "./github-app";
import { changeRepository } from "./service";

const id = z.int().positive();
const push = z.object({
  ref: z.string().max(1024), deleted: z.boolean(), after: z.string().regex(/^[0-9a-f]{40}$/),
  installation: z.object({ id }),
  repository: z.object({ id, full_name: z.literal(repositoryName), private: z.literal(true),
    default_branch: z.literal("main"), owner: z.object({ id }) }),
});
const limit = 4 * 1024 * 1024;
const stale = () => new Date(Date.now() - 180_000);
const reply = (status: number) => new Response(null, { status });

export async function receive(request: Request, schedule: (deliveryId: string) => void) {
  const secret = process.env.DSA_GITHUB_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) return reply(503);
  const sig = request.headers.get("x-hub-signature-256") ?? "";
  if (!/^sha256=[a-f0-9]{64}$/.test(sig)) return reply(401);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply(415);
  if (Number(request.headers.get("content-length")) > limit) return reply(413);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > limit) { await reader.cancel(); return reply(413); }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks);
  if (!timingSafeEqual(createHmac("sha256", secret).update(raw).digest(), Buffer.from(sig.slice(7),"hex"))) return reply(401);
  if (request.headers.get("x-github-event") !== "push") return reply(204);
  const delivery = z.guid().safeParse(request.headers.get("x-github-delivery"));
  let payload;
  try { payload = push.safeParse(JSON.parse(new TextDecoder("utf8",{fatal:true}).decode(raw))); }
  catch { return reply(400); }
  if (!delivery.success || !payload.success) return reply(400);
  const { repository, installation, ref, deleted, after } = payload.data;
  const owner = String(repository.owner.id);
  const config = repositoryConfig(owner);
  if (!config || config.repoId !== repository.id) return reply(403);
  if (deleted || ref !== "refs/heads/main" || /^0+$/.test(after)) return reply(204);
  const db = getDb();
  const row = await db.dsaRepository.findFirst({
    where: { repositoryId: String(repository.id), installationId: String(installation.id),
      account: { providerId: "github", accountId: owner } },
    select: { accountId: true, head: true },
  });
  if (!row) return reply(403);
  if (row.head === after) return reply(204);
  const deliveryId = delivery.data.toLowerCase();
  // GitHub signs the body, not the delivery header. Serialize admission for
  // this connection so a changed delivery ID cannot enqueue the same active head.
  const inserted = await db.$transaction(async tx => {
    const locked = await tx.$queryRaw<{ head: string }[]>`SELECT head FROM dsa_repositories
      WHERE "accountId" = ${row.accountId} AND "installationId" = ${String(installation.id)} FOR UPDATE`;
    if (!locked.length || locked[0].head === after) return { count: 0 };
    const running = await tx.dsaPush.findFirst({
      where: { accountId: row.accountId, head: after, state: { in: ["queued", "processing"] }, updatedAt: { gte: stale() } },
      select: { deliveryId: true },
    });
    if (running) return { count: 0 };
    return tx.dsaPush.createMany({ data: [{ deliveryId, head: after, accountId: row.accountId }], skipDuplicates: true });
  });
  if (!inserted.count) {
    const retry = await db.dsaPush.updateMany({
      where: { deliveryId, accountId: row.accountId, head: after,
        OR: [{ state: "failed" }, { state: { in: ["queued","processing"] }, updatedAt: { lt: stale() } }] },
      data: { state: "queued", lease: null, tries: 0 },
    });
    if (!retry.count) return reply(204);
  }
  schedule(deliveryId);
  return reply(202);
}

// An immutable lease fences a late worker, even when a deployment interrupts after().
export async function processPush(deliveryId: string) {
  const db = getDb();
  const lease = crypto.randomUUID();
  const claim = await db.dsaPush.updateMany({
    where: { deliveryId, OR: [{ state: "queued" }, { state: "processing", updatedAt: { lt: stale() } },
      { state: "failed", tries: { lt: 3 } }] },
    data: { state: "processing", lease, tries: { increment: 1 } },
  });
  if (!claim.count) return;
  const job = await db.dsaPush.findUnique({ where: { deliveryId }, include: {
    repository: { select: { version: true, account: { select: { userId: true } } } },
  } });
  if (!job || job.lease !== lease) return;
  const { repository, accountId } = job;
  try {
    const result = await changeRepository(repository.account.userId, { op: "scan", version: repository.version },
      { deliveryId, lease, accountId });
    if (result.ok) return;
  } catch { console.error(JSON.stringify({ devos: "error", source: "github-push" })); }
  await db.dsaPush.updateMany({ where: { deliveryId, lease }, data: { state: "failed", lease: null } });
}

export async function recoverPushes() {
  const jobs = await getDb().dsaPush.findMany({
    where: { updatedAt: { lt: stale() }, state: { in: ["failed", "queued", "processing"] }, tries: { lt: 3 } },
    orderBy: { createdAt: "asc" }, select: { deliveryId: true }, take: 3,
  });
  for (const job of jobs) await processPush(job.deliveryId);
}
