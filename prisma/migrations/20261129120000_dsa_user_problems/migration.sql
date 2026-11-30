-- Milestone 5 · checkpoint 5b: DSA logging (plan: docs/milestones/05b-plan.md §8).
-- Additive, plus one data-preserving copy. No table, column or row is dropped;
-- no existing value is changed. Postgres runs this file in ONE transaction.
--
-- Prisma's generated SQL adds dsa_attempts."userProblemId" as NOT NULL with no
-- value, which fails on existing rows. This file does the safe version:
-- create → copy → link → only then require.

-- ─── 1. Attempt outcome (decision C) ─────────────────────────────────────────
CREATE TYPE "AttemptOutcome" AS ENUM ('SOLVED', 'SOLVED_WITH_HELP', 'NOT_SOLVED');

-- ─── 2. The user's own copy of each problem (decision A) ─────────────────────
CREATE TABLE "dsa_user_problems" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL,
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "url" TEXT,
    "revisit" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dsa_user_problems_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "dsa_user_problems_problemId_idx" ON "dsa_user_problems"("problemId");
CREATE UNIQUE INDEX "dsa_user_problems_userId_problemId_key" ON "dsa_user_problems"("userId", "problemId");
-- Target of the attempts' composite foreign key (step 3).
CREATE UNIQUE INDEX "dsa_user_problems_id_userId_key" ON "dsa_user_problems"("id", "userId");

ALTER TABLE "dsa_user_problems" ADD CONSTRAINT "dsa_user_problems_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- RESTRICT: deleting a user's problem never deletes the shared catalog row.
ALTER TABLE "dsa_user_problems" ADD CONSTRAINT "dsa_user_problems_problemId_fkey"
    FOREIGN KEY ("problemId") REFERENCES "dsa_problems"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Sane values (the app validates the same; this is the backstop).
ALTER TABLE "dsa_user_problems" ADD CONSTRAINT "dsa_user_problems_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "dsa_user_problems" ADD CONSTRAINT "dsa_user_problems_topics_limit"
    CHECK (cardinality("topics") <= 10 AND char_length(array_to_string("topics", '')) <= 400);
ALTER TABLE "dsa_user_problems" ADD CONSTRAINT "dsa_user_problems_url_format"
    CHECK ("url" IS NULL OR (char_length("url") <= 500 AND "url" ~ '^https?://'));

-- 2b. Copy: one row per existing (user, problem). Details from that pair's most
--     recent attempt; Revisit if any of its attempts was marked REVISIT.
--     (Verified 2026-11-29: 24 attempts, 24 distinct pairs, so this is 1:1.)
WITH latest AS (
    SELECT DISTINCT ON ("userId", "problemId") "userId", "problemId", "title", "difficulty", "topics"
    FROM "dsa_attempts"
    ORDER BY "userId", "problemId", "solvedAt" DESC, "createdAt" DESC, "id" DESC
), grouped AS (
    SELECT "userId", "problemId", bool_or("status" = 'REVISIT') AS "revisit", min("createdAt") AS "firstLogged"
    FROM "dsa_attempts"
    GROUP BY "userId", "problemId"
)
INSERT INTO "dsa_user_problems" ("id", "userId", "problemId", "title", "difficulty", "topics", "revisit", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, l."userId", l."problemId", l."title", l."difficulty",
       COALESCE(l."topics", ARRAY[]::TEXT[]), g."revisit", g."firstLogged", CURRENT_TIMESTAMP
FROM latest AS l
JOIN grouped AS g USING ("userId", "problemId");

-- ─── 3. Attempts: outcome + link to the user's problem ───────────────────────
-- 3a. Every existing attempt was solved ("Revisit" meant solved, practise again).
ALTER TABLE "dsa_attempts" ADD COLUMN "outcome" "AttemptOutcome" NOT NULL DEFAULT 'SOLVED',
ADD COLUMN "userProblemId" TEXT;

-- 3b. Link each attempt to the copy made in 2b (same user, same catalog problem).
UPDATE "dsa_attempts" AS a
SET "userProblemId" = up."id"
FROM "dsa_user_problems" AS up
WHERE up."userId" = a."userId" AND up."problemId" = a."problemId";

-- 3c. Only now require it. Any unlinked row would make this fail and roll
--     back the WHOLE migration.
ALTER TABLE "dsa_attempts" ALTER COLUMN "userProblemId" SET NOT NULL;

CREATE INDEX "dsa_attempts_userProblemId_idx" ON "dsa_attempts"("userProblemId");

-- Composite FK: an attempt can only belong to a problem of the SAME user.
ALTER TABLE "dsa_attempts" ADD CONSTRAINT "dsa_attempts_userProblemId_userId_fkey"
    FOREIGN KEY ("userProblemId", "userId") REFERENCES "dsa_user_problems"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── 4. Deprecate the attempt's old detail columns (decision B) ──────────────
-- Data stays; the columns are no longer read or written, so new attempts leave
-- them empty. Dropping them is a separate, later step that needs approval.
ALTER TABLE "dsa_attempts" ALTER COLUMN "title" DROP NOT NULL,
ALTER COLUMN "difficulty" DROP NOT NULL;
