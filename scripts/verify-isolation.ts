/**
 * Live verification (Milestone 4): data isolation between users + logout.
 *
 * Runs against the RUNNING dev server (http://localhost:3000) and the real
 * database. With the owner's permission it:
 *   1. snapshots every existing user (ids, sign-in methods, data counts),
 *   2. creates a TEMPORARY user `isolation-test@devos.test` via Better Auth's
 *      own sign-up API (so the password is hashed exactly like real users),
 *   3. signs in to the running app as that user over HTTP and checks that no
 *      page or API response contains any other user's data,
 *   4. signs out and checks the old session cookie is dead,
 *   5. ALWAYS deletes only the temporary user (in `finally`), and
 *   6. re-snapshots to prove nothing else changed.
 *
 * It WRITES to the database (creates, then deletes, one temporary user), so it
 * only runs with an explicit confirmation flag and only against localhost.
 *
 * Usage (dev server must be running; get the database owner's OK first):
 *   npx tsx scripts/verify-isolation.ts --confirm-temporary-user
 *
 * Last run: 2026-11-28, 18/18 checks passed (docs/milestones/04-authentication.md).
 */
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { postgresOptions } from "../lib/postgres";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaClient } from "@/lib/generated/prisma/client";

if (!process.argv.includes("--confirm-temporary-user")) {
  console.error(
    "✗ Not run. This script creates and then deletes a temporary user in your database.\n" +
      "  Re-run with --confirm-temporary-user once you're sure (dev server on http://localhost:3000).",
  );
  process.exit(1);
}

process.loadEnvFile(".env.local");
const APP = "http://localhost:3000";
const TEST_EMAIL = "isolation-test@devos.test";
const TEST_PASSWORD = `Iso-${randomBytes(12).toString("base64url")}`; // random, never printed

const db = new PrismaClient({ adapter: new PrismaPg(postgresOptions(process.env.DIRECT_URL!)) });
const results: { check: string; pass: boolean; detail: string }[] = [];
const record = (check: string, pass: boolean, detail: string) => {
  results.push({ check, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${check} — ${detail}`);
};

async function snapshot() {
  const users = await db.user.findMany({ where: { email: { not: TEST_EMAIL } }, orderBy: { id: "asc" }, include: { accounts: { select: { id: true, providerId: true } } } });
  const out = [];
  for (const u of users) {
    const w = { where: { userId: u.id } };
    out.push({
      id: u.id,
      email: u.email,
      accounts: u.accounts.map((a) => `${a.providerId}:${a.id}`).sort(),
      projects: await db.project.count(w),
      tasks: await db.projectTask.count({ where: { project: { userId: u.id } } }),
      skills: await db.skill.count(w),
      dsa: await db.dsaAttempt.count(w),
      apps: await db.application.count(w),
      prep: await db.prepItem.count(w),
      goals: await db.goal.count(w),
      activity: await db.activityLog.count(w),
    });
  }
  return JSON.stringify(out);
}

/** Minimal cookie jar for HTTP calls to the running app. */
const jar = new Map<string, string>();
function storeCookies(res: Response) {
  for (const raw of res.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    const i = pair.indexOf("=");
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (!value || /max-age=0/i.test(raw)) jar.delete(name);
    else jar.set(name, value);
  }
}
const cookieHeader = (cookies = jar) => [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");

async function http(method: string, path: string, body?: unknown, cookie = cookieHeader()) {
  const res = await fetch(`${APP}${path}`, {
    method,
    redirect: "manual",
    headers: { origin: APP, cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}

async function main() {
  const existing = await db.user.findUnique({ where: { email: TEST_EMAIL } });
  if (existing) throw new Error(`${TEST_EMAIL} already exists; refusing to reuse it.`);

  const before = await snapshot();
  const owner = JSON.parse(before)[0] as { id: string };

  // Every name/company the OTHER user owns: none of these may appear for the test user.
  const ownerNames = [
    ...(await db.project.findMany({ where: { userId: owner.id }, select: { name: true } })).map((r) => r.name),
    ...(await db.skill.findMany({ where: { userId: owner.id }, select: { name: true } })).map((r) => r.name),
    ...(await db.application.findMany({ where: { userId: owner.id }, select: { company: true } })).map((r) => r.company),
    ...(await db.projectTask.findMany({ where: { project: { userId: owner.id } }, select: { title: true } })).map((r) => r.title),
  ];

  // Words that also appear in the app shell/framework for everyone (found during check 6): "DevOS", "React".
  const signInHtml = await (await fetch(`${APP}/sign-in`)).text();
  const forged = await (await fetch(`${APP}/projects`, { headers: { cookie: "better-auth.session_token=forged.token" } })).text();
  const distinctive = ownerNames.filter((n) => n.length > 3 && !signInHtml.includes(n) && !forged.includes(n));
  console.log(`Owner ${owner.id.slice(0, 6)}… has ${ownerNames.length} names; ${distinctive.length} are distinctive enough to detect a leak.`);

  // 1. Create the temporary user through Better Auth (same hashing as the app).
  const auth = betterAuth({
    baseURL: APP,
    secret: process.env.BETTER_AUTH_SECRET!,
    database: prismaAdapter(db, { provider: "postgresql" }),
    // autoSignIn off: creating the user must NOT create a session (the first run's
    // only failure came from this extra, unused session).
    emailAndPassword: { enabled: true, autoSignIn: false },
    logger: { disabled: true },
  });
  await auth.api.signUpEmail({ body: { email: TEST_EMAIL, password: TEST_PASSWORD, name: "Isolation Test" } });
  const testUser = await db.user.findUniqueOrThrow({ where: { email: TEST_EMAIL } });
  console.log(`Created temporary user ${testUser.id.slice(0, 6)}…`);

  try {
    // 2. Sign in to the RUNNING app over HTTP.
    const signIn = await http("POST", "/api/auth/sign-in/email", { email: TEST_EMAIL, password: TEST_PASSWORD }, "");
    storeCookies(signIn);
    record("test user can sign in (email/password)", signIn.status === 200, `HTTP ${signIn.status}`);

    const session = (await (await http("GET", "/api/auth/get-session")).json()) as { user?: { id: string } } | null;
    record("session resolves to the TEST user, not the owner", session?.user?.id === testUser.id && session?.user?.id !== owner.id, `session user ${session?.user?.id?.slice(0, 6)}…`);

    // 3. Every data page: no owner data, and the test user's own (empty) state.
    for (const path of ["/", "/projects", "/skills", "/dsa", "/internships", "/settings"]) {
      const res = await http("GET", path);
      const html = await res.text();
      const leaked = distinctive.filter((n) => html.includes(n));
      const redirected = res.status >= 300 && res.status < 400;
      record(`${path}: no owner data for the test user`, res.status === 200 && leaked.length === 0, redirected ? `unexpected redirect ${res.status}` : `HTTP ${res.status}, owner names found: ${leaked.length}/${distinctive.length}${leaked.length ? ` (${leaked.slice(0, 3).join(", ")})` : ""}`);
    }
    const projectsHtml = await (await http("GET", "/projects")).text();
    record("test user sees their own empty projects list", projectsHtml.includes("No projects yet"), "empty state rendered");
    const settingsHtml = await (await http("GET", "/settings")).text();
    record("settings shows the test user's email only", settingsHtml.includes(TEST_EMAIL) && !settingsHtml.includes(JSON.parse(before)[0].email), "own email present, owner email absent");

    // 4. Account API scoped to the caller.
    const accounts = (await (await http("GET", "/api/auth/list-accounts")).json()) as { providerId: string }[];
    record("list-accounts returns only the test user's sign-in method", Array.isArray(accounts) && accounts.length === 1 && accounts[0].providerId === "credential", JSON.stringify(accounts.map((a) => a.providerId)));
    const ownerGitHub = await db.account.findFirst({ where: { userId: owner.id, providerId: "github" }, select: { id: true } });
    if (ownerGitHub) {
      const unlink = await http("POST", "/api/auth/unlink-account", { accountId: ownerGitHub.id });
      const stillThere = await db.account.findUnique({ where: { id: ownerGitHub.id } });
      record("test user cannot unlink the OWNER's GitHub (guessing its id)", unlink.status >= 400 && Boolean(stillThere), `HTTP ${unlink.status}, owner's GitHub link still present: ${Boolean(stillThere)}`);
    }

    // 5. Logout invalidates the session.
    const oldCookies = new Map(jar);
    // The cookie value is "<token>.<signature>"; the `sessions` row stores the token.
    const cookieValue = decodeURIComponent([...jar].find(([k]) => k.endsWith("session_token"))?.[1] ?? "");
    const token = cookieValue.split(".")[0];
    const rowBefore = await db.session.findUnique({ where: { token }, select: { userId: true } });
    const sessionsBefore = await db.session.count({ where: { userId: testUser.id } });
    const signOut = await http("POST", "/api/auth/sign-out", {});
    storeCookies(signOut);
    const rowAfter = await db.session.findUnique({ where: { token } });
    const sessionsAfter = await db.session.count({ where: { userId: testUser.id } });
    record(
      "sign-out deletes THIS browser's session row",
      signOut.status === 200 && rowBefore?.userId === testUser.id && rowAfter === null,
      `HTTP ${signOut.status}, cookie's session row: ${rowBefore ? "present" : "missing"} → ${rowAfter ? "STILL PRESENT" : "deleted"}`,
    );
    record("no other sessions exist for the test user", sessionsBefore === 1 && sessionsAfter === 0, `session rows ${sessionsBefore} → ${sessionsAfter}`);
    const replay = await http("GET", "/api/auth/get-session", undefined, cookieHeader(oldCookies));
    const replayBody = await replay.text();
    record("old session cookie no longer authenticates (replay)", replayBody.trim() === "null", `get-session with old cookie → ${replayBody.trim().slice(0, 40)}`);
    const replayPage = await http("GET", "/projects", undefined, cookieHeader(oldCookies));
    const replayHtml = await replayPage.text();
    record("old cookie on /projects: redirected, no data", replayHtml.includes("NEXT_REDIRECT") && !replayHtml.includes("No projects yet"), `HTTP ${replayPage.status}, redirect instruction present`);
  } finally {
    // 6. Always remove ONLY the temporary user (sessions/accounts cascade).
    await db.user.delete({ where: { id: testUser.id, email: TEST_EMAIL } });
    console.log(`Deleted temporary user ${testUser.id.slice(0, 6)}…`);
  }

  const after = await snapshot();
  record("owner's account and data unchanged (before/after snapshot)", before === after, before === after ? "identical" : "DIFFERENT");
  record("temporary user fully removed", (await db.user.count({ where: { email: TEST_EMAIL } })) === 0 && (await db.session.count({ where: { userId: testUser.id } })) === 0, "no user or session rows left");

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error("✗ Aborted:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
