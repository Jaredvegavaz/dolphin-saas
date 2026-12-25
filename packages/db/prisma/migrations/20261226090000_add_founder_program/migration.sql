-- CreateEnum
CREATE TYPE "FounderApplicationStatus" AS ENUM ('NEW', 'CONTACTED', 'INVITED', 'DECLINED');

-- CreateTable
CREATE TABLE "FounderApplication" (
    "id" TEXT NOT NULL,
    "restaurantName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "branchCount" INTEGER NOT NULL DEFAULT 1,
    "currentSystem" TEXT,
    "notes" TEXT,
    "acceptedTermsVersion" TEXT NOT NULL,
    "status" "FounderApplicationStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FounderApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationInvitation" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistrationInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FounderApplication_email_key" ON "FounderApplication"("email");

-- CreateIndex
CREATE INDEX "FounderApplication_status_createdAt_idx" ON "FounderApplication"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationInvitation_codeHash_key" ON "RegistrationInvitation"("codeHash");

-- CreateIndex
CREATE INDEX "RegistrationInvitation_email_idx" ON "RegistrationInvitation"("email");

-- Both tables belong to the platform, so the role used by restaurants gets no access.
-- (Default privileges of the core migration would otherwise grant it.)
REVOKE ALL ON "FounderApplication", "RegistrationInvitation" FROM dolphin_app;
