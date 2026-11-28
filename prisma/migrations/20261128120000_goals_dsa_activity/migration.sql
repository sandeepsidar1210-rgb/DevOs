-- Milestone 5: goals, DSA & activity tracking.
-- Additive only, plus one data-preserving copy. Nothing is dropped and no
-- existing value is changed. Plan: docs/milestones/05-plan.md §4.
--
-- Prisma's generated SQL added dsa_attempts.title/difficulty as NOT NULL with
-- no default, which Postgres rejects on a non-empty table. This file does the
-- safe version: add nullable → copy from the catalog → then require.
-- Postgres runs a migration file in one transaction: all or nothing.

-- ─── 1. Per-user preferences ───────────────────────────────────────────────
CREATE TABLE "user_settings" (
    "userId" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "targetCodingMinutes" INTEGER NOT NULL DEFAULT 1200,
    "targetDsaProblems" INTEGER NOT NULL DEFAULT 15,
    "targetTasksShipped" INTEGER NOT NULL DEFAULT 8,
    "targetLearningSessions" INTEGER NOT NULL DEFAULT 3,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sane ranges (app validation enforces the same; this is the backstop).
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_time_zone_length" CHECK (char_length("timeZone") BETWEEN 1 AND 64);
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_target_coding_range" CHECK ("targetCodingMinutes" BETWEEN 0 AND 10080);
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_target_dsa_range" CHECK ("targetDsaProblems" BETWEEN 0 AND 500);
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_target_tasks_range" CHECK ("targetTasksShipped" BETWEEN 0 AND 500);
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_target_learning_range" CHECK ("targetLearningSessions" BETWEEN 0 AND 7);

-- ─── 2. Activity: optional note + optional link to the user's own project ─────
ALTER TABLE "activity_logs" ADD COLUMN "note" TEXT,
ADD COLUMN "projectId" TEXT;

CREATE INDEX "activity_logs_projectId_idx" ON "activity_logs"("projectId");

ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_note_length" CHECK ("note" IS NULL OR char_length("note") <= 280);
-- Tighten 0–1440 to 1–1440 (verified 2026-11-28: no zero-minute rows exist).
ALTER TABLE "activity_logs" DROP CONSTRAINT "activity_logs_minutes_range";
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_minutes_range" CHECK ("minutes" BETWEEN 1 AND 1440);

-- ─── 3. DSA: each attempt owns its displayed details (decision 1) ────────────
-- 3a. Add as nullable so existing rows are accepted.
ALTER TABLE "dsa_attempts" ADD COLUMN "title" TEXT,
ADD COLUMN "difficulty" "Difficulty",
ADD COLUMN "topics" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- 3b. Copy every attempt's current values from its catalog problem, so the
--     log looks exactly as before. (Verified: every attempt has a problem.)
UPDATE "dsa_attempts" AS a
SET "title" = p."title",
    "difficulty" = p."difficulty",
    "topics" = p."topics"
FROM "dsa_problems" AS p
WHERE p."id" = a."problemId";

-- 3c. Only now require them. If any row were still NULL, this statement
--     would fail and the WHOLE migration would roll back.
ALTER TABLE "dsa_attempts" ALTER COLUMN "title" SET NOT NULL,
ALTER COLUMN "difficulty" SET NOT NULL;

ALTER TABLE "dsa_attempts" ADD CONSTRAINT "dsa_attempts_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "dsa_attempts" ADD CONSTRAINT "dsa_attempts_time_range" CHECK ("timeMinutes" BETWEEN 0 AND 1440);

-- ─── 4. Goals ────────────────────────────────────────────────────────────────
ALTER TABLE "goals" ADD CONSTRAINT "goals_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "goals" ADD CONSTRAINT "goals_position_nonnegative" CHECK ("position" >= 0);
