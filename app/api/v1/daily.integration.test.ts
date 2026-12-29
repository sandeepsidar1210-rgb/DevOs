import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { Client } from "pg";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { mobileAuth } from "@/lib/auth/mobile";
import { getDb } from "@/lib/server/db";
import { deleteTestUsers, resolveTestDatabaseUrl, useTestDatabase } from "@/lib/testing/test-database";
import { addDays, todayKey } from "@/lib/dates";
import { reads } from "@/shared/daily";
import * as goals from "./goals/route";
import * as activity from "./activity/route";
import * as dsa from "./dsa/route";
import * as practice from "./practice/route";
import { savePractice } from "@/features/dsa/practice-actions";
import { practiceView } from "@/features/dsa/data/practice";
import * as today from "./today/route";
import { getGoalPlan } from "@/features/goals/data/queries";
import { getUserProblems } from "@/features/dsa/data/queries";
import { getActivityEntries } from "@/features/activity/data/queries";
import { createGoalAction, updateGoalAction, setGoalCompletedAction } from "@/features/goals/actions";
import { logActivityAction, updateActivityAction } from "@/features/activity/actions";
import { addAttemptAction, updateAttemptAction } from "@/features/dsa/actions";

// Real cookies, Prisma adapter, session resolver and web actions. Supply the
// framework request context here and keep sign-up away from demo adoption.
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: alice }) }));
vi.mock("next/server", async original => ({ ...await original<object>(), connection: async () => {} }));
vi.mock("@/lib/server/auth", () => ({ getAuth: () => auth }));
vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

const url = resolveTestDatabaseUrl();
const scope = "daily" + crypto.randomUUID().slice(0, 8);
const zone = "Pacific/Kiritimati";
const date = todayKey(zone);
const base = "http://localhost:3000";
const makeAuth = () => betterAuth({
  baseURL: base, secret: crypto.randomUUID() + crypto.randomUUID(),
  database: prismaAdapter(getDb(), { provider: "postgresql" }),
  emailAndPassword: { enabled: true }, ...mobileAuth,
});
let auth: ReturnType<typeof makeAuth>;
let alice: string, bob: string, uid: string;
async function account(name: string) {
  const result = await auth.api.signUpEmail({
    body: { name, email: scope + "-" + name + "@devos-integration.test", password: crypto.randomUUID() },
    asResponse: true,
  });
  expect(result.ok).toBe(true);
  return result.headers.get("set-cookie")!.split(";")[0];
}
type Routes = typeof goals;
function get(route: Pick<Routes, "GET">, cookie = alice, params = "") {
  return route.GET(new Request(base + "/" + params, { headers: { cookie } }));
}
function post(route: Routes, body: object, cookie = alice, extra = {}) {
  return route.POST(new Request(base, { method: "POST", body: JSON.stringify(body),
    headers: { cookie, "content-type": "application/json", "x-devos-client": "native", ...extra } }));
}
const key = () => crypto.randomUUID();

describe.skipIf(!url)("web and native daily data share one account", () => {
  let restore: () => void;
  beforeAll(async () => {
    restore = useTestDatabase(url!);
    auth = makeAuth();
    alice = await account("alice");
    bob = await account("bob");
    uid = (await auth.api.getSession({ headers: new Headers({ cookie: alice }) }))!.user.id;
    // Ownership checks need a date valid for both users. At UTC+14, Alice's
    // today can otherwise be in the future for a default-UTC second account.
    const bobId = (await auth.api.getSession({ headers: new Headers({ cookie: bob }) }))!.user.id;
    await getDb().userSettings.createMany({ data: [
      { userId: uid, timeZone: zone, targetDsaProblems: 9 },
      { userId: bobId, timeZone: zone },
    ] });
  });
  afterAll(async () => {
    await deleteTestUsers(getDb(), scope);
    await getDb().dsaProblem.deleteMany({ where: { slug: { startsWith: "itest-" + scope }, userProblems: { none: {} }, attempts: { none: {} } } });
    await getDb().$disconnect();
    restore();
  });

  it("reuses a cold connection and keeps the signed session across concurrent Today and DSA reads", async () => {
    const db = getDb();
    await db.$disconnect();
    const connects = vi.spyOn(Client.prototype, "connect");
    try {
      const first = await get(today);
      expect(first.status).toBe(200);
      const warm = connects.mock.calls.length;
      expect(warm).toBeGreaterThan(0);
      expect(getDb()).toBe(db);
      expect((await get(dsa)).status).toBe(200);
      expect(connects.mock.calls.length).toBe(warm);

      const responses = await Promise.all([get(today), get(dsa), get(practice)]);
      expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
      const day = reads.today.parse(await responses[0].json());
      expect(reads.dsa.parse(await responses[1].json()).solved).toBe(day.solved);
      expect(reads.practice.parse(await responses[2].json()).metrics.weekly).toBe(day.solvedThisWeek);
      expect(day.targetDsaProblems).toBe(9);
      expect((await auth.api.getSession({ headers: new Headers({ cookie: alice }) }))?.user.id).toBe(uid);
    } finally {
      connects.mockRestore();
    }
  });

  it("rejects missing sessions, forged origins, spoofed owners and malformed dates", async () => {
    for (const route of [today, goals, activity, dsa, practice]) {
      const response = await get(route, "");
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: { code: "UNAUTHENTICATED" } });
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    for (const route of [activity, goals, dsa, practice]) {
      expect((await post(route, {}, "")).status).toBe(401);
      expect((await post(route, {}, alice, { origin: "https://untrusted.example" })).status).toBe(403);
      expect((await post(route, {}, alice, { "x-devos-client": "" })).status).toBe(403);
      expect((await post(route, {}, alice, { "content-type": "text/plain" })).status).toBe(415);
    }
    expect((await post(goals, { op: "complete", id: "foreign", completed: true, userId: uid })).status).toBe(422);
    expect((await get(activity, alice, "?date=2026-02-31")).status).toBe(400);
    expect((await get(goals, alice, "?userId=foreign")).status).toBe(400);
    expect(reads.today.parse(await (await get(today)).json())).toMatchObject({ today: date, timeZone: zone, targetDsaProblems: 9 });
  });

  it("syncs goal create, edit, complete and reopen and refuses duplicate and stale writes", async () => {
    const before = { title: "Study trees", category: "DSA" };
    const change = { op: "create", requestId: key(), data: { date, ...before } };
    expect((await post(goals, change)).status).toBe(200);
    expect((await post(goals, change)).status).toBe(409);
    const rows = (await getGoalPlan(uid, date)).goals;
    expect(rows).toHaveLength(1);
    const id = rows[0].id;
    const complete = { op: "complete", id, completed: true };
    expect((await post(goals, complete, bob)).status).toBe(404);
    expect((await post(goals, complete)).ok).toBe(true);
    expect((await getGoalPlan(uid, date)).goals[0].completed).toBe(true);
    const edit = { op: "edit", id, before, data: { ...before, title: "Graphs" } };
    expect((await post(goals, edit)).ok).toBe(true);
    expect((await getGoalPlan(uid, date)).goals[0].title).toBe("Graphs");
    await updateGoalAction(id, { ...before, title: "Web edit" });
    expect((await post(goals, { ...edit, before: edit.data })).status).toBe(409);
    await setGoalCompletedAction(id, false);
    await createGoalAction({ date, ...before });
    const plan = reads.goals.parse(await (await get(goals)).json());
    expect(plan).toMatchObject({ completed: 0, total: 2 });
    expect(plan.goals[0].title).toBe("Web edit");
    expect(reads.goals.parse(await (await get(goals, bob)).json()).total).toBe(0);
  });

  it("shares coding records, daily totals and history, preserving manual ownership", async () => {
    const before = { date, category: "learning", minutes: 35, note: null, projectId: null };
    const create = { op: "create", requestId: key(), data: before };
    expect((await post(activity, create)).ok).toBe(true);
    expect((await post(activity, create)).status).toBe(409);
    const [{ id }] = await getActivityEntries(uid, date, date);
    const edit = { op: "edit", id, before, data: { ...before, minutes: 47 } };
    expect((await post(activity, edit, bob)).status).toBe(404);
    expect((await post(activity, edit)).ok).toBe(true);
    expect((await getActivityEntries(uid, date, date))[0].minutes).toBe(47);
    await updateActivityAction(id, { ...before, minutes: 60 });
    expect((await post(activity, { ...edit, before: edit.data })).status).toBe(409);
    await logActivityAction({ ...before, date: addDays(date, -1) });
    const data = reads.activity.parse(await (await get(activity)).json());
    expect(data.entries).toHaveLength(2);
    expect(data.days).toHaveLength(91);
    expect(data.days.slice(-2).map(d => d.minutes)).toEqual([35, 60]);
    expect(reads.today.parse(await (await get(today)).json()).week.at(-1)?.minutes).toBe(60);
  });

  it("shares DSA history and progress, denying foreign and outdated attempts", async () => {
    const before = { date, timeMinutes: 20, outcome: "Not solved" };
    const data = { ...before, title: "ITest " + scope, difficulty: "Easy", platform: "LeetCode", topics: ["Arrays"], url: "" };
    expect((await post(dsa, { op: "log", requestId: key(), data })).ok).toBe(true);
    const [problem] = await getUserProblems(uid);
    const add = { op: "attempt", id: problem.id, requestId: key(), data: before };
    expect((await post(dsa, add, bob)).status).toBe(404);
    expect((await post(dsa, add)).ok).toBe(true);
    expect((await post(dsa, add)).status).toBe(409);
    const id = problem.attempts[0].id;
    const edit = { op: "edit", id, before, data: { ...before, outcome: "Solved" } };
    expect((await post(dsa, edit, bob)).status).toBe(404);
    expect((await post(dsa, edit)).ok).toBe(true);
    expect((await getUserProblems(uid))[0].attempts.find(a => a.id === id)?.outcome).toBe("Solved");
    await updateAttemptAction(id, { ...before, timeMinutes: 42 });
    expect((await post(dsa, { ...edit, before: edit.data })).status).toBe(409);
    await addAttemptAction(problem.id, { ...before, outcome: "Solved with help" });
    const snapshot = reads.dsa.parse(await (await get(dsa)).json());
    expect(snapshot.solved).toBe(1);
    expect(snapshot.problems[0].attempts).toHaveLength(3);
    expect(snapshot.problems[0].attempts.find(a => a.id === id)?.timeMinutes).toBe(42);
    expect(reads.dsa.parse(await (await get(dsa, bob)).json()).problems).toEqual([]);
  });

  it("keeps personal imports and notes scoped across the authenticated API and web actions", async () => {
    const username = "tester";
    expect(await savePractice({ op: "connect", username, repositoryId: null })).toMatchObject({ ok: true });
    const { tracking, solved } = reads.practice.parse(await (await get(practice)).json());
    const profileId = tracking.profile!.id;
    const file = {
      version: 1, username,
      submissions: [{
        id: "1515", problemId: "27", slug: "itest-" + scope + "-arrays", title: "Remove Element",
        difficulty: "Easy", topics: ["Array"], verdict: "Accepted", submittedAt: "2025-01-01T12:01:00Z",
      }],
    };
    const payload = { op: "sync", profileId, resolution: "Review", file };
    expect((await post(practice, payload, bob)).status).toBe(404);
    const response = await post(practice, payload);
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: { ok: true } });
    const web = await practiceView(uid);
    expect(web.solved).toBe(solved + 1);
    const imported = web.problems.find(p => p.externalProblemId === "27")!;
    expect(imported.attempts[0].date).toBe("2025-01-02");
    const journal = {
      op: "journal", id: imported.id,
      before: { notes: "", learning: "Learning" },
      data: { notes: "Try two pointers", learning: "Practicing" },
    };
    expect((await savePractice(journal)).ok).toBe(true);
    expect((await post(practice, journal, bob)).status).toBe(404);
    const result = reads.practice.parse(await (await get(practice)).json());
    expect(result.problems.find(p => p.id === imported.id)?.notes).toBe(journal.data.notes);
    expect(reads.practice.parse(await (await get(practice, bob)).json()).tracking.profile).toBeNull();
  });
});
