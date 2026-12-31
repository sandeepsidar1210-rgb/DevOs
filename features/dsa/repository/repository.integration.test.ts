import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { processPush, receive } from "./webhook";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { GET, POST } from "@/app/api/v1/repository/route";
import { getDb } from "@/lib/server/db";
import { clearRateLimits, createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import * as automatic from "./automatic";
import { getDsaCounts } from "../data/queries";
import { GET as practiceApi } from "@/app/api/v1/practice/route";
import { practiceView } from "../data/practice";
import { logProblem } from "../service";
import * as dsa from "../service";
import { Refuse } from "@/lib/server/transactions";
import { repositoryView } from "@/shared/repository";
import { repositoryName } from "./github-app";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/server/current-user", () => ({ resolveSessionUser: async () => session.id ? session : null }));
vi.setConfig({ testTimeout: 120000, hookTimeout: 90000 });
const url = resolveTestDatabaseUrl();
const scope = "reposcan" + crypto.randomUUID().slice(0, 8);
const endpoint = "http://localhost:3000/api/v1/repository";
const post = (data: unknown, web = false, origin = "http://localhost:3000") => POST(new Request(endpoint, {
  method: "POST", body: JSON.stringify(data), headers: {
    "x-devos-client": web ? "web" : "native", "content-type": "application/json",
    ...(web ? { origin, "sec-fetch-site": "same-origin" } : {}),
  },
}));
const read = async () => repositoryView.parse(await (await GET(new Request(endpoint))).json());
async function queue() {
  const q = await read();
  if (!q.available) throw Error("Queue missing");
  return q;
}
const first = { op: "scan", version: null };
const sha = (letter: string) => letter.repeat(40);
const file = (path: string, hash: string) => ({ type: "blob", mode: "100644", path, size: 100, sha: sha(hash) });
const account = { login: repositoryName.split("/")[0], id: 101 };
const permissions = { contents: "read", metadata: "read" };
let extras: ReturnType<typeof file>[] = [];
let head = sha("a"), failTree = false;
const http = vi.fn(async (url: string) => {
  const json = Response.json;
  if (url.endsWith("/installation")) return json({ id: 3, account, app_id: 77, repository_selection: "selected", suspended_at: null, permissions });
  if (url.endsWith("/access_tokens")) return json({ token: "fixture", expires_at: new Date(Date.now() + 3600000).toISOString(), permissions });
  if (url.endsWith("/" + repositoryName)) return json({ id: 88, full_name: repositoryName, owner: account, default_branch: "main", private: true });
  if (url.endsWith("/git/ref/heads/main")) return json({ object: { type: "commit", sha: head } });
  if (url.includes("/git/trees/")) return json({ truncated: failTree, tree: [
    file(scope + (head === sha("a") ? "one.cpp" : "renamed.cpp"), "c"),
    file(scope + "two.c", "d"), file(scope + "two.cpp", "e"),
    file(scope + "three.sql", "f"), ...extras,
  ] });
  throw Error("unexpected");
});
describe.skipIf(!url)("private repository on isolated Neon", () => {
  let restore: () => void, a: string, b: string, accountId: string;
  beforeAll(async () => {
    restore = useTestDatabase(url!);
    const db = getDb();
    a = await createTestUser(db, scope, "a");
    b = await createTestUser(db, scope, "b");
    const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const githubId = String(Math.floor(100000000000 + Math.random() * 1000000000));
    account.id = Number(githubId);
    vi.stubEnv("DSA_GITHUB_WEBHOOK_SECRET","").stubEnv("DSA_GITHUB_APP_ID", "77").stubEnv("DSA_GITHUB_OWNER_ID", githubId)
      .stubEnv("DSA_GITHUB_REPOSITORY_ID", "88").stubEnv("DSA_GITHUB_PRIVATE_KEY", key)
      .stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    accountId = (await db.account.create({ data: { providerId: "github", accountId: githubId, userId: a } })).id;
    await db.account.create({ data: { providerId: "github", accountId: scope, userId: b } });
    vi.stubGlobal("fetch", http);
    expect(await logProblem(a, { platform: "LeetCode", title: scope + " two", date: "2025-04-11",
      difficulty: "Hard", topics: ["Personal"], outcome: "Solved", timeMinutes: 20 })).toEqual({ ok: true });
    await db.dsaUserProblem.updateMany({ where: { userId: a }, data: { notes: "Keep me" } });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (!restore) return;
    const db = getDb();
    if (a) await clearRateLimits(db, [a]);
    await deleteTestUsers(db, scope);
    await db.dsaProblem.deleteMany({ where: { slug: { startsWith: scope }, userProblems: { none: {} }, attempts: { none: {} } } });
    await db.$disconnect();
    restore();
  });
  it("rejects anonymous, wrong identity, forged fields and cross-site access", async () => {
    session.id = "";
    expect((await GET(new Request(endpoint))).status).toBe(401);
    expect((await post(first)).status).toBe(401);
    session.id = b;
    expect(await read()).toEqual({ available: false });
    expect((await post(first)).status).toBe(404);
    session.id = a;
    expect((await post(first, true, "https://other.example")).status).toBe(403);
    expect((await post({ ...first, repositoryId: "foreign" })).status).toBe(422);
    expect(http).not.toHaveBeenCalled();
  });
  it("scans from web, reviews on native, and atomically rejects a racing replay", async () => {
    session.id = a;
    expect((await post(first, true)).status).toBe(200);
    const q = await queue();
    expect(q.pending).toHaveLength(3);
    expect(q.pending.find(x => x.key === scope + "two")).toMatchObject({ solved: true, difficulty: "Hard", languages: ["C", "C++"] });
    expect((await post({ op: "scan", version: q.version })).status).toBe(429);
    const review = { op: "complete", key: scope + "one", title: scope + " one", difficulty: "Medium",
      date: "2025-03-11", timeMinutes: 17, version: q.version };
    session.id = b;
    expect((await post(review)).status).toBe(404);
    session.id = a;
    expect((await post({ ...review, date: "9998-12-31" })).status).toBe(422);
    expect((await post({ ...review, key: scope + "two", title: scope + " two" })).status).toBe(422);
    expect((await queue()).version).toEqual(q.version);
    // Fail after the shared service has created an attempt. The enclosing
    // transaction must undo the new user problem, attempt and review decision.
    const save = dsa.logProblemInTransaction;
    const injected = vi.spyOn(dsa, "logProblemInTransaction").mockImplementationOnce(async (...args) => {
      await save(...args);
      throw new Refuse({ ok: false, message: "Injected rollback" });
    });
    try {
      const failed = await post(review);
      expect(failed.status).toBe(422);
      expect((await failed.json()).error.message).toBe("Injected rollback");
    } finally {
      injected.mockRestore();
    }
    expect((await queue()).version).toBe(q.version);
    expect(await getDb().dsaAttempt.count({ where: { userId: a } })).toBe(1);
    expect(await getDb().dsaUserProblem.count({ where: { userId: a } })).toBe(1);
    const statuses = await Promise.all([post(review), post(review, true)]);
    expect(statuses.map(r => r.status).sort()).toEqual([200, 409]);
    const web = await practiceView(a);
    expect(web.solved).toBe(2);
    expect(web.problems.find(p => p.title === review.title)?.attempts).toMatchObject([{ date: review.date, outcome: "Solved", submission: null }]);
    expect(web.problems.find(p => p.title === scope + " two")).toMatchObject({ notes: "Keep me", topics: ["Personal"], difficulty: "Hard" });
    expect(await getDb().dsaSubmission.count({ where: { userId: a } })).toBe(0);
    expect((await practiceView(b)).problems).toHaveLength(0);
  });
  it("keeps checkpoint on malformed tree, resumes, handles rename and disconnect without deleting solves", async () => {
    session.id = a;
    const db = getDb();
    const backdate = () => db.dsaRepository.update({ where: { accountId }, data: { lastSync: new Date(0) } });
    await backdate();
    const q = await queue();
    head = sha("b");
    failTree = true;
    const sync = { op: "scan", version: q.version };
    expect((await post(sync)).status).toBe(502);
    expect(await queue()).toEqual(q);
    failTree = false;
    expect((await post(sync)).status).toBe(200);
    const next = await queue();
    expect(next.summary).toContain("1 renamed");
    expect(next.pending).toHaveLength(2);
    await backdate();
    http.mockClear();
    expect((await post({ op: "scan", version: next.version })).status).toBe(200);
    expect(http.mock.calls.some(([path]) => path.includes("/trees/"))).toBe(false);
    const latest = await queue();
    expect((await post({ op: "skip", key: scope + "three", version: latest.version }, true)).status).toBe(200);
    const last = await queue();
    expect(last.pending).toHaveLength(1);
    expect((await post({ op: "disconnect", version: last.version })).status).toBe(200);
    expect((await queue()).version).toBeNull();
    expect(await db.dsaAttempt.count({ where: { userId: a } })).toBe(2);
    expect(await db.dsaSync.count({ where: { userId: a, success: false } })).toBe(1);
  });
  it("processes only linked pushes once, rolls back failures and catches up with manual sync", async () => {
    const db = getDb();
    session.id = a;
    const secret = crypto.randomUUID();
    vi.stubEnv("DSA_GITHUB_WEBHOOK_SECRET",secret);
    expect((await post(first)).status).toBe(200);
    const initial = await queue();
    const before = await practiceView(a);
    const schedule = vi.fn();
    const deliver = async (id: string, installation = 3) => {
      const body = JSON.stringify({ installation: { id: installation }, ref: "refs/heads/main", after: head, deleted: false,
        repository: { id: 88, owner: account, private: true, full_name: repositoryName, default_branch: "main" } });
      return (await receive(new Request(endpoint,{method:"POST",body,headers:{
        "content-type":"application/json","x-github-event":"push","x-github-delivery":id,
        "x-hub-signature-256":"sha256="+createHmac("sha256",secret).update(body).digest("hex"),
      }}),schedule)).status;
    };
    head = sha("1");
    extras = [file("Hard/Graph/"+scope+"matrix.cpp","1"),file(scope+"matrix.py","2"),file(scope+"sum.c","3")];
    const id = crypto.randomUUID();
    expect(await deliver(id,4)).toBe(403);
    expect(await deliver(id)).toBe(202);
    expect(await deliver(id)).toBe(204);
    expect(await deliver(crypto.randomUUID())).toBe(204);
    expect(schedule).toHaveBeenCalledTimes(1);
    failTree = true;
    await processPush(id);
    expect(await queue()).toMatchObject({version:initial.version,automation:"failed"});
    expect((await practiceView(a)).solved).toBe(before.solved);
    failTree = false;
    expect(await deliver(id)).toBe(202);
    const actual = automatic.recordChanges;
    // A serialization conflict can retry the transaction before we reach the
    // injected refusal. Keep the failure scoped to this entire worker call.
    let reachedRollback = false;
    const fail = vi.spyOn(automatic, "recordChanges").mockImplementation(async (...args) => {
      await actual(...args);
      reachedRollback = true;
      throw new Refuse({ ok: false, message: "Injected rollback" });
    });
    try { await processPush(id); } finally { fail.mockRestore(); }
    expect(reachedRollback).toBe(true);
    expect(await queue()).toMatchObject({version:initial.version,automation:"failed"});
    expect((await practiceView(a)).solved).toBe(before.solved);
    expect(await deliver(id)).toBe(202);
    await Promise.all([processPush(id), processPush(id)]);
    expect(await deliver(id)).toBe(204);
    expect(await deliver(crypto.randomUUID())).toBe(204);
    const synced = await practiceView(a);
    expect(synced.solved).toBe(before.solved+2);
    expect(synced.metrics.difficulty.Unknown).toBe(1);
    expect(synced.metrics.topics).toContainEqual({topic:"Graph",count:1});
    expect(synced.metrics.today).toBe(2);
    expect(synced.metrics.streak).toBe(1);
    expect(await getDsaCounts(a,synced.today)).toEqual({solved:synced.solved,solvedThisWeek:synced.metrics.weekly});
    const native = await practiceApi(new Request("https://example.org/api/v1/practice",{headers:{"x-devos-dsa":"15"}}));
    expect((await native.json()).problems).toEqual(synced.problems);
    const legacy = await practiceApi(new Request("https://example.org/api/v1/practice"));
    expect(JSON.stringify((await legacy.json()).problems)).not.toContain('"Unknown"');
    expect(synced.problems.find(p=>p.title.endsWith("matrix"))?.attempts).toMatchObject([{repository:true,submission:null}]);
    expect(await db.dsaSubmission.count({where:{userId:a}})).toBe(0);
    expect((await practiceView(b)).solved).toBe(0);
    const q = await queue();
    expect(q.summary).toContain("2 solves");
    head = sha("2");
    extras = [file("Medium/"+scope+"sum.c","4")];
    await db.dsaRepository.update({ where: { accountId }, data: { lastSync: new Date(0) } });
    expect((await post({op:"scan",version:q.version})).status).toBe(200);
    const final = await practiceView(a);
    expect(final.solved).toBe(synced.solved);
    expect(final.problems.find(p=>p.title.endsWith("sum"))).toMatchObject({difficulty:"Medium",attempts:[{repository:true}]});
    expect(final.problems.find(p=>p.notes==="Keep me")?.difficulty).toBe("Hard");
    expect((await queue()).summary).toContain("1 revisions");
  });
});
