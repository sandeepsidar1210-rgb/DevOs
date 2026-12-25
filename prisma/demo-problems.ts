import type { PrismaClient } from "../lib/generated/prisma/client";

// Updating/deleting the parent cascades to attempts through the composite FK.
// Return Prisma promises so callers include these in the full demo transaction.
export function transferDemoProblems(db: PrismaClient, from: string, to: string) {
  return db.dsaUserProblem.updateMany({ where: { userId: from }, data: { userId: to } });
}

export function resetDemoProblems(db: PrismaClient, userId: string) {
  return db.dsaUserProblem.deleteMany({ where: { userId } });
}
