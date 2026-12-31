import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as database from "@/lib/server/db";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { changeRepository } from "./service";
import { processPush, recoverPushes } from "./webhook";

vi.mock("server-only", () => ({}));
vi.mock("./service", () => ({ changeRepository: vi.fn(async () => ({ ok: false })) }));
vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });
const url = resolveTestDatabaseUrl();
const scope = "recovery" + crypto.randomUUID().slice(0, 8);

describe.skipIf(!url)("recovery claims on isolated PostgreSQL", () => {
  let restore: () => void;
  let accountId: string;
  const head = "a".repeat(40);
  const seed = async (state: string, tries: number, order: number, fresh = false) => {
    const createdAt = new Date(Date.now() - 600000 + order * 1000);
    const deliveryId = crypto.randomUUID();
    await getDb().dsaPush.create({ data: {
      deliveryId, state, tries, head, accountId, createdAt,
      updatedAt: fresh ? new Date() : createdAt, lease: state === "processing" ? "old" : null,
    } });
    return deliveryId;
  };
  const row = (deliveryId: string) => getDb().dsaPush.findUniqueOrThrow({ where: { deliveryId } });

  beforeAll(async () => {
    restore = useTestDatabase(url!);
    const db = getDb();
    const userId = await createTestUser(db, scope, "worker");
    const account = await db.account.create({ data: { userId, providerId: "github", accountId: scope } });
    accountId = account.id;
    await db.dsaRepository.create({ data: {
      accountId, head, repositoryId: scope, installationId: scope, version: crypto.randomUUID(),
      lastSync: new Date(), manifest: { groups: [], summary: "" },
    } });
    // Scope the cron's global selection to this fixture. Leave the real SQL
    // eligibility predicates, ordering, limit and atomic claims in place.
    const scoped = db.$extends({ query: { dsaPush: {
      findMany({ args, query }) {
        args.where = { AND: [args.where ?? {}, { accountId }] };
        return query(args);
      },
    } } });
    vi.spyOn(database, "getDb").mockReturnValue(scoped as unknown as typeof db);
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    await getDb().dsaPush.deleteMany({ where: { accountId } });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    if (!restore) return;
    const db = getDb();
    await deleteTestUsers(db, scope);
    await db.$disconnect();
    restore();
  });

  it("reclaims a stale lease once while competing workers leave a live lease alone", async () => {
    const stale = await seed("processing", 1, 0);
    const live = await seed("processing", 1, 1, true);
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    vi.mocked(changeRepository).mockImplementationOnce(async () => {
      entered.resolve();
      await release.promise;
      return { ok: false };
    });
    const owner = processPush(stale);
    try {
      await Promise.race([entered.promise, owner]);
      await Promise.all([processPush(stale), processPush(live)]);
    } finally {
      release.resolve();
      await owner;
    }
    expect(changeRepository).toHaveBeenCalledTimes(1);
    const job = vi.mocked(changeRepository).mock.calls[0][2]!;
    expect(job.deliveryId).toBe(stale);
    expect(job.lease).not.toBe("old");
    expect(await row(stale)).toMatchObject({ state: "failed", tries: 2, lease: null });
    expect(await row(live)).toMatchObject({ state: "processing", tries: 1, lease: "old" });
  });

  it("skips exhausted receipts and processes at most three eligible jobs oldest first", async () => {
    const failed = await seed("failed", 3, 0);
    const interrupted = await seed("processing", 3, 1);
    const active = await seed("processing", 1, 2, true);
    const eligible = [await seed("processing", 1, 3), await seed("queued", 0, 4), await seed("failed", 2, 5)];
    const waiting = await seed("queued", 0, 6);
    await recoverPushes();
    expect(vi.mocked(changeRepository).mock.calls.map(call => call[2]?.deliveryId)).toEqual(eligible);
    expect(await row(eligible[2])).toMatchObject({ tries: 3, state: "failed" });
    expect(await row(failed)).toMatchObject({ tries: 3, state: "failed" });
    expect(await row(interrupted)).toMatchObject({ tries: 3, lease: "old" });
    expect(await row(active)).toMatchObject({ tries: 1, lease: "old" });
    expect(await row(waiting)).toMatchObject({ tries: 0, state: "queued" });
    await recoverPushes();
    expect(changeRepository).toHaveBeenCalledTimes(4);
    expect(await row(waiting)).toMatchObject({ tries: 1, state: "failed" });
  });
});
