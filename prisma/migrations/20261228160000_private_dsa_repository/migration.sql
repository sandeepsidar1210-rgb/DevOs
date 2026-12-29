CREATE TABLE "dsa_repositories" (
    "accountId" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "head" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "lastSync" TIMESTAMP(3) NOT NULL,
    "manifest" JSONB NOT NULL,
    CONSTRAINT "dsa_repositories_pkey" PRIMARY KEY ("accountId"),
    CONSTRAINT "dsa_repositories_accountId_fkey" FOREIGN KEY ("accountId")
      REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
