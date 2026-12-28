-- AlterTable
ALTER TABLE "dsa_user_problems" ADD COLUMN     "externalProblemId" TEXT,
ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "learning" TEXT NOT NULL DEFAULT 'Learning',
ADD COLUMN     "notes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sourcePlatform" "Platform";

-- AlterTable
ALTER TABLE "dsa_attempts" ADD COLUMN     "submissionId" TEXT;

-- CreateTable
CREATE TABLE "dsa_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "username" TEXT NOT NULL,
    "repositoryId" TEXT,
    "lastSuccess" TIMESTAMP(3),
    "lastRemote" TIMESTAMP(3),

    CONSTRAINT "dsa_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dsa_syncs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "success" BOOLEAN NOT NULL,
    "message" TEXT NOT NULL,

    CONSTRAINT "dsa_syncs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dsa_submissions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "externalId" TEXT NOT NULL,
    "externalProblemId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "accepted" BOOLEAN NOT NULL,
    "language" TEXT,
    "origin" TEXT NOT NULL,
    "minutesKnown" BOOLEAN NOT NULL,

    CONSTRAINT "dsa_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dsa_profiles_userId_platform_key" ON "dsa_profiles"("userId", "platform");

-- CreateIndex
CREATE INDEX "dsa_syncs_userId_platform_createdAt_idx" ON "dsa_syncs"("userId", "platform", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "dsa_submissions_id_userId_key" ON "dsa_submissions"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "dsa_submissions_userId_platform_externalId_key" ON "dsa_submissions"("userId", "platform", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "dsa_user_problems_userId_sourcePlatform_externalProblemId_key" ON "dsa_user_problems"("userId", "sourcePlatform", "externalProblemId");

-- CreateIndex
CREATE UNIQUE INDEX "dsa_attempts_submissionId_userId_key" ON "dsa_attempts"("submissionId", "userId");

-- AddForeignKey
ALTER TABLE "dsa_attempts" ADD CONSTRAINT "dsa_attempts_submissionId_userId_fkey" FOREIGN KEY ("submissionId", "userId") REFERENCES "dsa_submissions"("id", "userId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dsa_profiles" ADD CONSTRAINT "dsa_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dsa_syncs" ADD CONSTRAINT "dsa_syncs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dsa_submissions" ADD CONSTRAINT "dsa_submissions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

