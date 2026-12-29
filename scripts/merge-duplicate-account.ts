/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║  AUDIT RECORD — ONE-TIME MIGRATION, ALREADY APPLIED. DO NOT RE-RUN.    ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 *
 * What happened (Milestone 4, applied 2026-11-28 with the owner's explicit,
 * written confirmation, after a dry run):
 *   The first account was created with a mistyped email (…@email.com) and,
 *   being the first real account, adopted all the demo data. A second, EMPTY
 *   account was then created with the correct email (…@gmail.com).
 *   This script, in ONE transaction:
 *     1. deleted the empty duplicate user  lRwSjk… (0 data rows; its single
 *        password sign-in method cascaded), then
 *     2. changed the data-owning user  QmmItS…  to the correct email.
 *   Kept user's id, password and all 120 data rows were untouched; verified
 *   independently afterwards (1 user, no orphaned rows). Details:
 *   docs/milestones/04-authentication.md → "Issues found and fixed", item 4.
 *
 * Why it's kept: it documents exactly what was changed in production data
 * and how, so the change is auditable.
 *
 * Why it cannot run accidentally (three independent layers):
 *   1. LOCKED: it exits immediately, before reading .env.local or opening a
 *      database connection, unless `--unlock-completed-migration` is passed.
 *   2. Dry run by default: even unlocked, it only writes with `--apply`.
 *   3. Preconditions: it refuses unless exactly 2 users exist, the duplicate
 *      owns NO data, the keeper owns data, the target email is the single
 *      allowlisted email, and no GitHub link exists. The database now has 1
 *      user with GitHub linked, so all of these fail today.
 *   It is not referenced by any npm script.
 *
 * Original behaviour (for reference):
 *   npx tsx scripts/merge-duplicate-account.ts --unlock-completed-migration            (dry run)
 *   npx tsx scripts/merge-duplicate-account.ts --unlock-completed-migration --apply    (writes)
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { postgresOptions } from "../lib/postgres";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { parseAllowlist } from "@/lib/auth/policy";

if (!process.argv.includes("--unlock-completed-migration")) {
  console.error(
    "✗ This one-time migration was already applied on 2026-11-28 and is kept as an audit record.\n" +
      "  It is locked and did nothing: no environment was read and no database connection was opened.\n" +
      "  See the header of scripts/merge-duplicate-account.ts and docs/milestones/04-authentication.md.",
  );
  process.exit(1);
}

process.loadEnvFile(".env.local");
const apply = process.argv.includes("--apply");
const db = new PrismaClient({ adapter: new PrismaPg(postgresOptions(process.env.DIRECT_URL!)) });

const mask = (email: string) => email.replace(/^(.)(.*?)(.)@/, (_m, a: string, _b: string, c: string) => `${a}***${c}@`);

async function ownedRows(tx: Pick<PrismaClient, "project" | "skill" | "dsaAttempt" | "application" | "prepItem" | "goal" | "activityLog">, userId: string) {
  const where = { where: { userId } };
  const [projects, skills, attempts, applications, prep, goals, activity] = await Promise.all([
    tx.project.count(where),
    tx.skill.count(where),
    tx.dsaAttempt.count(where),
    tx.application.count(where),
    tx.prepItem.count(where),
    tx.goal.count(where),
    tx.activityLog.count(where),
  ]);
  return { projects, skills, attempts, applications, prep, goals, activity, total: projects + skills + attempts + applications + prep + goals + activity };
}

function fail(message: string): never {
  console.error(`✗ Refusing: ${message}`);
  process.exit(1);
}

async function main() {
  const allowlist = parseAllowlist(process.env.DEVOS_ALLOWED_EMAILS);
  if (allowlist.size !== 1) fail(`expected exactly one allowlisted email, found ${allowlist.size}.`);
  const [correctEmail] = [...allowlist];

  const users = await db.user.findMany({ include: { accounts: { select: { providerId: true } } }, orderBy: { createdAt: "asc" } });
  if (users.length !== 2) fail(`expected exactly 2 users, found ${users.length}.`);

  const duplicate = users.find((u) => u.email.toLowerCase() === correctEmail);
  const keeper = users.find((u) => u.email.toLowerCase() !== correctEmail);
  if (!duplicate || !keeper) fail("couldn't identify the keeper and the duplicate by email.");
  if (users.some((u) => u.accounts.some((a) => a.providerId === "github"))) fail("a GitHub link already exists; inspect manually.");

  const keeperRows = await ownedRows(db, keeper.id);
  const duplicateRows = await ownedRows(db, duplicate.id);
  if (duplicateRows.total !== 0) fail(`the duplicate owns ${duplicateRows.total} data rows; it is not empty.`);
  if (keeperRows.total === 0) fail("the keeper owns no data; nothing to preserve, inspect manually.");

  console.log("Plan:");
  console.log(`  KEEP   user ${keeper.id}  ${mask(keeper.email)} → email becomes ${mask(correctEmail)}`);
  console.log(`         owns ${JSON.stringify(keeperRows)}; sign-in methods: ${keeper.accounts.map((a) => a.providerId).join(", ")}`);
  console.log(`  DELETE user ${duplicate.id}  ${mask(duplicate.email)} (owns ${duplicateRows.total} data rows; its ${duplicate.accounts.length} sign-in method(s) and sessions cascade)`);

  if (!apply) {
    console.log("\nDry run only. Nothing was changed. Re-run with --apply to perform it.");
    return;
  }

  await db.$transaction(async (tx) => {
    // Re-check inside the transaction: the duplicate must still be empty.
    const recheck = await ownedRows(tx, duplicate.id);
    if (recheck.total !== 0) throw new Error(`duplicate gained ${recheck.total} rows; aborting`);
    await tx.user.delete({ where: { id: duplicate.id } }); // frees the unique email first
    await tx.user.update({ where: { id: keeper.id }, data: { email: correctEmail } });
  });

  const after = await db.user.findUnique({ where: { id: keeper.id }, include: { accounts: { select: { providerId: true } } } });
  console.log(`\n✓ Applied. Keeper ${after!.id} now has email ${mask(after!.email)}; owns ${JSON.stringify(await ownedRows(db, keeper.id))}.`);
  console.log(`  Users remaining: ${await db.user.count()}.`);
}

main()
  .catch((e) => {
    console.error("✗ Failed (no changes were committed):", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
