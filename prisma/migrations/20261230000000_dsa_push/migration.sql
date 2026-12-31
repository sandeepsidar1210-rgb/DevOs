ALTER TYPE "Difficulty" ADD VALUE 'UNKNOWN';
ALTER TABLE "dsa_attempts" ADD COLUMN "repositoryKey" TEXT;
CREATE UNIQUE INDEX "dsa_attempts_userId_repositoryKey_key" ON "dsa_attempts"("userId", "repositoryKey");

CREATE TABLE "dsa_pushes" (
    "deliveryId" TEXT PRIMARY KEY,
    "accountId" TEXT NOT NULL REFERENCES "dsa_repositories"("accountId") ON DELETE CASCADE ON UPDATE CASCADE,
    "head" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'queued' CHECK ("state" IN ('queued','processing','failed','done')),
    "lease" TEXT,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "dsa_pushes_accountId_createdAt_idx" ON "dsa_pushes"("accountId", "createdAt");
CREATE INDEX "dsa_pushes_state_updatedAt_idx" ON "dsa_pushes"("state", "updatedAt");
