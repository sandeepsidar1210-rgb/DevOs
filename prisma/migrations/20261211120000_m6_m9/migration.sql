-- Milestones 6-9: skills & internships, GitHub, AI mentor (Reports need no tables).
-- ADDITIVE ONLY: new tables, new enums and nullable columns. No existing row,
-- column or constraint is changed or removed. One transaction: all or nothing.

-- CreateEnum
CREATE TYPE "RoundOutcome" AS ENUM ('PENDING', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "MentorRole" AS ENUM ('USER', 'ASSISTANT');

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "repositoryId" TEXT;

-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "url" TEXT;

-- CreateTable
CREATE TABLE "skill_evidence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "projectId" TEXT,
    "userProblemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_goals" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skillId" TEXT,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_rounds" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "date" DATE,
    "outcome" "RoundOutcome" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "github_accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "githubId" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "github_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repositories" (
    "id" TEXT NOT NULL,
    "githubAccountId" TEXT NOT NULL,
    "githubId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT,
    "primaryLanguage" TEXT,
    "languages" JSONB NOT NULL DEFAULT '[]',
    "stars" INTEGER NOT NULL DEFAULT 0,
    "isFork" BOOLEAN NOT NULL DEFAULT false,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "pushedAt" TIMESTAMP(3),

    CONSTRAINT "repositories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contribution_days" (
    "githubAccountId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "contribution_days_pkey" PRIMARY KEY ("githubAccountId","date")
);

-- CreateTable
CREATE TABLE "contribution_months" (
    "githubAccountId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "commits" INTEGER NOT NULL,
    "pullRequests" INTEGER NOT NULL,
    "issues" INTEGER NOT NULL,
    "reviews" INTEGER NOT NULL,

    CONSTRAINT "contribution_months_pkey" PRIMARY KEY ("githubAccountId","month")
);

-- CreateTable
CREATE TABLE "mentor_conversations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mentor_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentor_messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" "MentorRole" NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mentor_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insights" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "insights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentor_usage" (
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "mentor_usage_pkey" PRIMARY KEY ("userId","date")
);

-- CreateIndex
CREATE INDEX "skill_evidence_userId_idx" ON "skill_evidence"("userId");

-- CreateIndex
CREATE INDEX "skill_evidence_skillId_idx" ON "skill_evidence"("skillId");

-- CreateIndex
CREATE INDEX "skill_evidence_projectId_idx" ON "skill_evidence"("projectId");

-- CreateIndex
CREATE INDEX "skill_evidence_userProblemId_idx" ON "skill_evidence"("userProblemId");

-- CreateIndex
CREATE INDEX "learning_goals_userId_idx" ON "learning_goals"("userId");

-- CreateIndex
CREATE INDEX "learning_goals_skillId_idx" ON "learning_goals"("skillId");

-- CreateIndex
CREATE INDEX "interview_rounds_applicationId_idx" ON "interview_rounds"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "github_accounts_userId_key" ON "github_accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "repositories_githubAccountId_githubId_key" ON "repositories"("githubAccountId", "githubId");

-- CreateIndex
CREATE INDEX "mentor_conversations_userId_updatedAt_idx" ON "mentor_conversations"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "mentor_messages_conversationId_createdAt_idx" ON "mentor_messages"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "insights_userId_weekStart_key" ON "insights"("userId", "weekStart");

-- CreateIndex
CREATE INDEX "projects_repositoryId_idx" ON "projects"("repositoryId");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_evidence" ADD CONSTRAINT "skill_evidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_evidence" ADD CONSTRAINT "skill_evidence_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_evidence" ADD CONSTRAINT "skill_evidence_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_evidence" ADD CONSTRAINT "skill_evidence_userProblemId_fkey" FOREIGN KEY ("userProblemId") REFERENCES "dsa_user_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_rounds" ADD CONSTRAINT "interview_rounds_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_accounts" ADD CONSTRAINT "github_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repositories" ADD CONSTRAINT "repositories_githubAccountId_fkey" FOREIGN KEY ("githubAccountId") REFERENCES "github_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_days" ADD CONSTRAINT "contribution_days_githubAccountId_fkey" FOREIGN KEY ("githubAccountId") REFERENCES "github_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_months" ADD CONSTRAINT "contribution_months_githubAccountId_fkey" FOREIGN KEY ("githubAccountId") REFERENCES "github_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentor_conversations" ADD CONSTRAINT "mentor_conversations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentor_messages" ADD CONSTRAINT "mentor_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "mentor_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insights" ADD CONSTRAINT "insights_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentor_usage" ADD CONSTRAINT "mentor_usage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backstops for app validation
ALTER TABLE "skill_evidence" ADD CONSTRAINT "skill_evidence_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_progress_range" CHECK ("progress" BETWEEN 0 AND 100);
ALTER TABLE "interview_rounds" ADD CONSTRAINT "interview_rounds_title_length" CHECK (char_length("title") BETWEEN 1 AND 120);
ALTER TABLE "contribution_days" ADD CONSTRAINT "contribution_days_count_nonnegative" CHECK ("count" >= 0);
ALTER TABLE "mentor_usage" ADD CONSTRAINT "mentor_usage_nonnegative" CHECK ("requests" >= 0 AND "inputTokens" >= 0 AND "outputTokens" >= 0);
