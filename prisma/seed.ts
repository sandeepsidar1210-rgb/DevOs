/**
 * Seeds the demo user and their demo data.
 *
 *   npm run db:seed             → creates the demo user + data if they have no data yet
 *   npm run db:seed -- --reset  → DELETES the demo user's data and recreates it
 *
 * The first real account to sign up adopts the demo data (lib/server/adopt-demo-data.ts).
 * After that, this script does nothing.
 *
 * Runs outside Next.js (via tsx), so it builds its own Prisma client rather
 * than importing lib/server/db.ts (which is marked server-only).
 * Safe by default: it never overwrites data you've created unless you pass --reset.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { postgresOptions } from "../lib/postgres";
import { resetDemoProblems } from "./demo-problems";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { addDays, fromDateKey, todayKey } from "@/lib/dates";
import { activityCategoryMap, goalCategoryMap } from "@/features/dashboard/data/mappers";
import { difficultyMap, platformMap } from "@/features/dsa/data/mappers";
import { prepAreaMap, stageMap } from "@/features/internships/data/mappers";
import { projectStatusMap } from "@/features/projects/data/mappers";
import { skillCategoryMap } from "@/features/skills/data/mappers";
import { DEMO_USER_EMAIL } from "@/lib/server/demo-user";
import { sampleDashboardData } from "./seed-data/dashboard";
import { sampleProblems } from "./seed-data/dsa";
import { slugify } from "@/features/dsa/lib/urls";
import { sampleApplications, samplePrepItems } from "./seed-data/internships";
import { sampleProjects } from "./seed-data/projects";
import { sampleSkills } from "./seed-data/skills";

/** The date the seed files were written against; shifted to today on each run. */
const SEED_ANCHOR_DATE = "2026-11-21";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* optional */
  }
}

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("✗ DATABASE_URL / DIRECT_URL not set. See docs/DATABASE-SETUP.md.");
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaPg(postgresOptions(connectionString)) });
const reset = process.argv.includes("--reset");

const today = todayKey();
const offsetDays = Math.round((fromDateKey(today).getTime() - fromDateKey(SEED_ANCHOR_DATE).getTime()) / 86_400_000);
/** Move a seed date (YYYY-MM-DD or ISO datetime) forward so the demo looks current. */
const shiftKey = (key: string) => addDays(key.slice(0, 10), offsetDays);
const shiftDateTime = (iso: string) => new Date(new Date(iso).getTime() + offsetDays * 86_400_000);
// Same rule the app uses to find catalog problems (features/dsa/lib/urls.ts).

async function main() {
  // Since Milestone 4 the first real account adopts the demo data. Once real
  // accounts exist, recreating an unreachable demo user would only add orphaned rows.
  const realUsers = await db.user.count({ where: { email: { not: DEMO_USER_EMAIL } } });
  if (realUsers > 0) {
    console.log(`✓ ${realUsers} real account(s) exist, so demo data isn't seeded (the first account adopted it).`);
    return;
  }

  const user = await db.user.upsert({
    where: { email: DEMO_USER_EMAIL },
    update: {},
    create: { email: DEMO_USER_EMAIL, name: "Demo Developer" },
  });

  const existing = await db.project.count({ where: { userId: user.id } }) + (await db.skill.count({ where: { userId: user.id } }));
  if (existing > 0 && !reset) {
    console.log(`✓ Demo user exists with data (${existing} projects/skills). Nothing changed.`);
    console.log("  Run `npm run db:seed -- --reset` to delete it and reseed.");
    return;
  }

  if (reset) {
    console.log("↺ Resetting demo user's data…");
    await db.$transaction([
      db.project.deleteMany({ where: { userId: user.id } }), // tasks cascade
      db.skill.deleteMany({ where: { userId: user.id } }),
      resetDemoProblems(db, user.id), // attempts cascade
      db.application.deleteMany({ where: { userId: user.id } }),
      db.prepItem.deleteMany({ where: { userId: user.id } }),
      db.goal.deleteMany({ where: { userId: user.id } }),
      db.activityLog.deleteMany({ where: { userId: user.id } }),
    ]);
  }

  // Projects + tasks
  for (const p of sampleProjects) {
    const updatedAt = shiftDateTime(p.updatedAt);
    await db.project.create({
      data: {
        userId: user.id,
        name: p.name,
        description: p.description,
        status: projectStatusMap.toDb(p.status),
        stack: p.stack,
        createdAt: updatedAt,
        updatedAt,
        tasks: {
          create: p.tasks.map((t, position) => ({ title: t.title, done: t.done, position, completedAt: t.done ? updatedAt : null })),
        },
      },
    });
  }

  await db.skill.createMany({
    data: sampleSkills.map((s, i) => ({
      userId: user.id,
      name: s.name,
      category: skillCategoryMap.toDb(s.category),
      level: s.level,
      target: s.target,
      // Spread createdAt so "order added" is stable.
      createdAt: new Date(Date.now() - (sampleSkills.length - i) * 1000),
    })),
  });

  // DSA: shared catalog (identity, upsert) → the user's own copy → one solved attempt (M5b).
  for (const p of sampleProblems) {
    const platform = platformMap.toDb(p.platform);
    const problem = await db.dsaProblem.upsert({
      where: { platform_slug: { platform, slug: slugify(p.title) } },
      update: {},
      create: { platform, slug: slugify(p.title), title: p.title, difficulty: difficultyMap.toDb(p.difficulty), topics: p.topics },
    });
    const userProblem = await db.dsaUserProblem.create({
      data: {
        userId: user.id,
        problemId: problem.id,
        title: p.title,
        difficulty: difficultyMap.toDb(p.difficulty),
        topics: p.topics,
        revisit: p.status === "Revisit",
      },
    });
    await db.dsaAttempt.create({
      data: {
        userId: user.id,
        problemId: problem.id,
        userProblemId: userProblem.id,
        outcome: "SOLVED",
        solvedAt: fromDateKey(shiftKey(p.solvedAt)),
        timeMinutes: p.timeMinutes,
      },
    });
  }

  await db.application.createMany({
    data: sampleApplications.map((a) => ({
      userId: user.id,
      company: a.company,
      role: a.role,
      location: a.location,
      stage: stageMap.toDb(a.stage),
      nextStep: a.nextStep ?? null,
      createdAt: fromDateKey(shiftKey(a.updatedAt)),
      updatedAt: fromDateKey(shiftKey(a.updatedAt)),
    })),
  });

  await db.prepItem.createMany({
    data: samplePrepItems.map((item, i) => ({
      userId: user.id,
      title: item.title,
      area: prepAreaMap.toDb(item.area),
      done: item.done,
      position: i,
    })),
  });

  await db.goal.createMany({
    data: sampleDashboardData.goals.map((g, position) => ({
      userId: user.id,
      title: g.title,
      category: goalCategoryMap.toDb(g.category),
      date: fromDateKey(today),
      completed: g.completed,
      completedAt: g.completed ? new Date() : null,
      position,
    })),
  });

  await db.activityLog.createMany({
    data: sampleDashboardData.activity.flatMap((day) =>
      (["projects", "dsa", "learning"] as const)
        .filter((category) => day[category] > 0)
        .map((category) => ({
          userId: user.id,
          date: fromDateKey(shiftKey(day.date)),
          category: activityCategoryMap.toDb(category),
          minutes: day[category],
        })),
    ),
  });

  console.log(
    `✓ Seeded demo user ${DEMO_USER_EMAIL}: ${sampleProjects.length} projects, ${sampleSkills.length} skills, ` +
      `${sampleProblems.length} DSA attempts, ${sampleApplications.length} applications, ${sampleDashboardData.goals.length} goals, ` +
      `${sampleDashboardData.activity.length} days of activity (dates shifted by ${offsetDays} days).`,
  );
}

main()
  .catch((error) => {
    console.error("✗ Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
