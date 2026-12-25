import "server-only";
import { transferDemoProblems } from "../../prisma/demo-problems";
import { getDb } from "./db";
import { DEMO_USER_EMAIL } from "./demo-user";

/**
 * Hand the seeded demo data to the FIRST real account (decided in M4).
 *
 * Runs right after a user is created. It only acts when:
 *  - the demo user still exists, and
 *  - the new user is the only non-demo user.
 * Then, in one transaction, every user-owned row moves to the new user and
 * the demo user is deleted. Later sign-ups start empty.
 *
 * Returns the number of rows moved (0 when nothing happened).
 */
export async function adoptDemoData(newUserId: string): Promise<number> {
  const db = getDb();
  const demo = await db.user.findUnique({ where: { email: DEMO_USER_EMAIL }, select: { id: true } });
  if (!demo || demo.id === newUserId) return 0;

  const realUsers = await db.user.count({ where: { email: { not: DEMO_USER_EMAIL } } });
  if (realUsers !== 1) return 0;

  const from = { where: { userId: demo.id }, data: { userId: newUserId } };
  const results = await db.$transaction([
    db.project.updateMany(from),
    db.skill.updateMany(from),
    transferDemoProblems(db, demo.id, newUserId),
    db.application.updateMany(from),
    db.prepItem.updateMany(from),
    db.goal.updateMany(from),
    db.activityLog.updateMany(from),
    db.user.delete({ where: { id: demo.id } }),
  ]);
  const moved = results.slice(0, -1).reduce((sum, r) => sum + ("count" in r ? r.count : 0), 0);
  console.info(`[auth] Moved ${moved} demo rows to the first account and removed the demo user.`);
  return moved;
}
