import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { createTestUser, deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { reads } from "@/shared/daily";
import { changePractice } from "./practice-service";
import { practiceView } from "./data/practice";
import { savePractice } from "./practice-actions";
import { logProblem, updateAttempt, deleteAttempt, updateProblem } from "./service";
import { GET, POST } from "@/app/api/v1/practice/route";
import { GET as legacy } from "@/app/api/v1/dsa/route";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const user = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/server/current-user", () => ({
  getCurrentUserId: async () => user.id,
  resolveSessionUser: async () => (user.id ? { id: user.id } : null),
}));
vi.mock("@/lib/server/auth", () => ({
  getAuth: () => ({ api: { getAccessToken: async () => ({ accessToken: "fixture" }) } }),
}));
vi.setConfig({ testTimeout: 90000, hookTimeout: 60000 });

const url = resolveTestDatabaseUrl();
const scope = "practice" + crypto.randomUUID().slice(0, 8);
const base = "http://localhost:3000/api/v1/practice";
const request = () => new Request(base);
const post = (data: unknown, extra = {}) =>
  POST(
    new Request(base, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { "x-devos-client": "native", "content-type": "application/json", ...extra },
    }),
  );
const read = async () => reads.practice.parse(await (await GET(request())).json());
const row = {
  id: "101",
  problemId: "123",
  slug: scope,
  title: "Practice " + scope,
  topics: ["Stacks"],
  difficulty: "Easy",
  submittedAt: "2025-01-01T16:00:00Z",
  verdict: "Accepted",
};
const file = { version: 1, username: "tester", submissions: [row] };
const connect = { op: "connect", username: file.username, repositoryId: null };
const manual = {
  title: row.title,
  platform: "LeetCode",
  difficulty: "Medium",
  topics: ["Personal"],
  url: "https://leetcode.com/problems/" + scope + "/",
  date: "2025-01-02",
  outcome: "Solved with help",
  timeMinutes: 16,
};

describe.skipIf(!url)("M14 shared practice (isolated)", () => {
  let restore: () => void, a: string, b: string;
  beforeAll(async () => {
    restore = useTestDatabase(url!);
    a = await createTestUser(getDb(), scope, "one");
    b = await createTestUser(getDb(), scope, "two");
    await getDb().userSettings.create({ data: { userId: a, timeZone: "Asia/Tokyo" } });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await deleteTestUsers(getDb(), scope);
    await getDb().dsaProblem.deleteMany({
      where: { slug: { startsWith: scope }, userProblems: { none: {} }, attempts: { none: {} } },
    });
    await getDb().$disconnect();
    restore();
  });
  it("validates ownership, origin, account names and strict payloads", async () => {
    user.id = "";
    expect((await GET(request())).status).toBe(401);
    expect((await post(connect)).status).toBe(401);
    user.id = a;
    expect((await post(connect, { origin: "https://other.example" })).status).toBe(403);
    expect((await post({ ...connect, username: "/bad" })).status).toBe(422);
    expect((await post({ ...connect, cookie: "invalid" })).status).toBe(422);
    expect((await post({ ...connect, repositoryId: "foreign" })).status).toBe(404);
    expect((await post({ op: "sync", profileId: "foreign", resolution: "Review", file })).status).toBe(404);
  });

  it("links one manual solve with consent, normalizes midnight, protects corrections and suppresses replays", async () => {
    user.id = a;
    expect(await logProblem(a, manual)).toMatchObject({ ok: true });
    expect(await savePractice(connect)).toMatchObject({ ok: true });
    const {
      tracking,
      problems: [p],
    } = await read();
    const profileId = tracking.profile!.id;
    const sync = { op: "sync", profileId, resolution: "Review", file };
    const journal = {
      op: "journal",
      id: p.id,
      before: { learning: "Learning", notes: "" },
      data: { learning: "Confident", notes: "My note" },
    };
    user.id = b;
    expect((await post(sync)).status).toBe(404);
    expect((await post(journal)).status).toBe(404);
    expect((await post({ op: "disconnect", profileId })).status).toBe(404);
    expect((await read()).problems).toEqual([]);
    user.id = a;
    expect((await post(journal)).status).toBe(200);
    expect((await post(journal)).status).toBe(409);
    expect((await post(sync)).status).toBe(409);
    expect((await read()).tracking.profile?.lastSuccess).toBeNull();
    const another = { ...row, id: "401", problemId: "456", slug: scope + "-extra", title: "Another " + scope };
    const mixed = { ...sync, file: { ...file, submissions: [another, row] } };
    expect((await post(mixed)).status).toBe(409);
    expect((await read()).problems).toHaveLength(1);
    expect(await getDb().dsaProblem.count({ where: { slug: another.slug } })).toBe(0);
    expect((await post({ ...sync, file: { ...file, username: "other" } })).status).toBe(409);
    expect(await savePractice({ ...sync, resolution: "Match" })).toMatchObject({ ok: true });
    const first = await read();
    expect(first.problems).toHaveLength(1);
    expect(first.problems[0]).toMatchObject({
      id: p.id,
      externalProblemId: "123",
      imported: false,
      difficulty: "Medium",
      notes: "My note",
      learning: "Confident",
      topics: ["Personal"],
      attempts: [{ timeMinutes: 16, outcome: "Solved with help", submission: { accepted: true, origin: "matched" } }],
    });
    expect((await post(sync)).ok).toBe(true);
    expect((await updateProblem(a, p.id, { ...manual, url: "https://leetcode.com/problems/other/" })).ok).toBe(false);
    const second = { ...row, id: "102", submittedAt: "2025-01-03T01:00:00Z", verdict: "Rejected" };
    const batch = { ...sync, file: { ...file, submissions: [row, second, second] } };
    expect((await post(batch)).status).toBe(200);
    const web = await practiceView(a);
    expect(web.solved).toBe(1);
    expect(web.metrics.recent).toHaveLength(2);
    expect(web.problems[0].attempts).toHaveLength(2);
    expect(web.metrics.recent[0]).toMatchObject({ accepted: false, minutesKnown: false });
    expect(reads.dsa.parse(await (await legacy(request())).json()).problems).toHaveLength(1);
    const conflict = { ...sync, file: { ...file, submissions: [{ ...row, id: "103", slug: scope + "-other" }] } };
    expect((await post(conflict)).status).toBe(409);
    expect((await post({ ...sync, file: { ...file, submissions: [{ ...row, verdict: "Rejected" }] } })).status).toBe(
      409,
    );
    const id = web.problems[0].attempts[0].id;
    expect((await updateAttempt(a, id, { date: "2025-01-03", timeMinutes: 23, outcome: "Solved" })).ok).toBe(true);
    expect((await post(batch)).ok).toBe(true);
    expect((await read()).problems[0].attempts[0].timeMinutes).toBe(23);
    expect((await deleteAttempt(a, id)).ok).toBe(true);
    expect((await post(batch)).ok).toBe(true);
    expect((await post({ op: "disconnect", profileId })).ok).toBe(true);
    expect((await read()).problems[0].attempts).toHaveLength(1);
    expect((await post(sync)).status).toBe(404);
    expect((await logProblem(a, { ...manual, date: "2025-01-04" })).ok).toBe(true);
    expect((await logProblem(a, { ...manual, platform: "Codeforces", url: "", title: scope })).ok).toBe(true);
    expect((await read()).solved).toBe(2);
  });

  it("fails closed on transport, schema or identity errors, retries and caches the last successful result", async () => {
    user.id = b;
    const gh = String(Date.now());
    const db = getDb();
    await db.account.create({ data: { userId: b, accountId: gh, providerId: "github" } });
    const account = await db.gitHubAccount.create({ data: { userId: b, githubId: gh, login: "tester" } });
    const repo = await db.repository.create({
      data: {
        githubId: gh,
        githubAccountId: account.id,
        name: scope,
        languages: [],
        fullName: "tester/" + scope,
        url: "https://github.com/tester/" + scope,
      },
    });
    expect((await changePractice(a, { ...connect, repositoryId: repo.id })).ok).toBe(false);
    expect((await post({ ...connect, repositoryId: repo.id })).ok).toBe(true);
    const profileId = (await read()).tracking.profile!.id;
    const run = () => post({ op: "sync", profileId, resolution: "Review" });
    const valid = {
      viewer: { login: "tester", databaseId: Number(gh) },
      node: {
        id: gh,
        owner: { login: "tester" },
        visibility: "PUBLIC",
        object: { isBinary: false, isTruncated: false, byteSize: 420, text: JSON.stringify(file) },
      },
    };
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce(Response.json({ data: {} }))
      .mockResolvedValueOnce(Response.json({ data: { ...valid, viewer: { login: "tester", databaseId: 1 } } }))
      .mockResolvedValueOnce(Response.json({ data: valid }));
    vi.stubGlobal("fetch", fetcher);
    expect((await run()).status).toBe(502);
    expect((await run()).status).toBe(422);
    expect((await run()).status).toBe(409);
    expect((await read()).problems).toHaveLength(0);
    expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect((await read()).problems[0]).toMatchObject({ imported: true, externalProblemId: "123", difficulty: "Easy" });
    expect((await read()).tracking.history.filter((x) => !x.success)).toHaveLength(3);
  });
});
