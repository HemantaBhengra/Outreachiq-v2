-- AlterEnum
ALTER TYPE "CampaignStatus" ADD VALUE 'STOPPED';

-- AlterEnum
ALTER TYPE "DeliveryStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RecipientGroup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipientGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipientGroupMember" (
    "groupId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,

    CONSTRAINT "RecipientGroupMember_pkey" PRIMARY KEY ("groupId","recipientId")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecipientGroup_userId_name_key" ON "RecipientGroup"("userId", "name");

-- CreateIndex
CREATE INDEX "RecipientGroupMember_recipientId_idx" ON "RecipientGroupMember"("recipientId");

-- AddForeignKey
ALTER TABLE "RecipientGroup" ADD CONSTRAINT "RecipientGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipientGroupMember" ADD CONSTRAINT "RecipientGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "RecipientGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipientGroupMember" ADD CONSTRAINT "RecipientGroupMember_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "Recipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
