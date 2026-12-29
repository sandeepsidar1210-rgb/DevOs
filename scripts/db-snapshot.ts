/**
 * READ-ONLY database snapshot, used to prove a migration preserved data.
 *
 *   npx tsx scripts/db-snapshot.ts test   → TEST_DATABASE_URL (Neon branch)
 *   npx tsx scripts/db-snapshot.ts main   → DIRECT_URL (real database)
 *
 * Prints per-table row counts, applied migrations, and a fingerprint of how
 * every DSA entry DISPLAYS (title, difficulty, topics, date, minutes, status).
 * The details come from wherever the live schema keeps them: the catalog
 * (before M5), the attempt (M5a), or the user's own problem (M5b, with the
 * status computed as the app shows it). Equal fingerprints = the DSA log
 * looks identical. Only SELECTs.
 */
import { createHash } from "node:crypto";
import { Client } from "pg";
import { endpointHost, postgresOptions } from "../lib/postgres";

process.loadEnvFile(".env.local");
const target = process.argv[2];
const url = target === "test" ? process.env.TEST_DATABASE_URL : target === "main" ? process.env.DIRECT_URL : undefined;
if (!url) {
  console.error("Usage: npx tsx scripts/db-snapshot.ts <test|main>  (and the matching URL must be set)");
  process.exit(1);
}
if (target === "test" && [process.env.DIRECT_URL, process.env.DATABASE_URL].some(real => real && endpointHost(real) === endpointHost(url))) {
  console.error("TEST_DATABASE_URL equals the real database URL; refusing.");
  process.exit(1);
}

const connection = postgresOptions(url);
const TABLES = [
  "users", "sessions", "accounts", "verifications", "projects", "project_tasks", "skills",
  "dsa_problems", "dsa_attempts", "applications", "prep_items", "goals", "activity_logs", "user_settings", "dsa_user_problems",
];

async function main() {
  const c = new Client(connection);
  await c.connect();
  try {
    const exists = async (t: string) => (await c.query(`select to_regclass($1) is not null as e`, [`public.${t}`])).rows[0].e as boolean;
    const counts: Record<string, number | "absent"> = {};
    for (const t of TABLES) counts[t] = (await exists(t)) ? (await c.query(`select count(*)::int n from "${t}"`)).rows[0].n : "absent";

    const migrations = (await c.query(`select migration_name from _prisma_migrations where finished_at is not null and rolled_back_at is null order by migration_name`)).rows.map((r) => r.migration_name);

    // How each DSA entry is DISPLAYED, whichever schema is live.
    const hasUserProblems = await exists("dsa_user_problems");
    const hasOwnDetails = (await c.query(`select count(*)::int n from information_schema.columns where table_name='dsa_attempts' and column_name='title'`)).rows[0].n === 1;
    const source = hasUserProblems ? "userProblem" : hasOwnDetails ? "attempt" : "catalog";
    const sql = {
      // M5b: details + Revisit on the user's problem; status as the app computes it.
      userProblem: `select a.id, up.title, up.difficulty::text, array_to_string(up.topics, '|') topics, a."solvedAt"::text d, a."timeMinutes" m,
          case when up.revisit then 'REVISIT'
               when exists (select 1 from dsa_attempts x where x."userProblemId" = up.id and x.outcome in ('SOLVED', 'SOLVED_WITH_HELP')) then 'SOLVED'
               else 'UNSOLVED' end s
        from dsa_attempts a join dsa_user_problems up on up.id = a."userProblemId" order by a.id`,
      attempt: `select a.id, a.title, a.difficulty::text, array_to_string(a.topics, '|') topics, a."solvedAt"::text d, a."timeMinutes" m, a.status::text s from dsa_attempts a order by a.id`,
      catalog: `select a.id, p.title, p.difficulty::text, array_to_string(p.topics, '|') topics, a."solvedAt"::text d, a."timeMinutes" m, a.status::text s from dsa_attempts a join dsa_problems p on p.id = a."problemId" order by a.id`,
    }[source];
    const dsaRows = (await c.query(sql)).rows;
    const fingerprint = createHash("sha256").update(JSON.stringify(dsaRows)).digest("hex").slice(0, 16);
    const nullDetails =
      source === "userProblem"
        ? (await c.query(`select count(*)::int n from dsa_attempts a left join dsa_user_problems up on up.id = a."userProblemId" where up.id is null or up.title is null`)).rows[0].n
        : source === "attempt"
          ? (await c.query(`select count(*)::int n from dsa_attempts where title is null or difficulty is null`)).rows[0].n
          : "n/a";

    const host = new URL(url!).hostname.split(".")[0].replace(/^(ep-[a-z]+-[a-z]+).*/, "$1…");
    console.log(JSON.stringify({ target, host, migrations, counts, dsa: { source, rows: dsaRows.length, fingerprint, nullDetails } }, null, 1));
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
