-- AlterEnum
ALTER TYPE "CampaignStatus" ADD VALUE 'SCHEDULED' AFTER 'DRAFT';

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN "scheduledAt" TIMESTAMP(3), ADD COLUMN "scheduleError" TEXT;

-- CreateTable
CREATE TABLE "EmailUsage" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "EmailUsage_pkey" PRIMARY KEY ("userId","day")
);

-- CreateIndex
CREATE INDEX "Campaign_status_scheduledAt_idx" ON "Campaign"("status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "EmailUsage" ADD CONSTRAINT "EmailUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
