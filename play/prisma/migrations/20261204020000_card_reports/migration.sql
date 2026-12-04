-- Card reports from accounts and guests, plus a moderation status for Discover.
-- Apply with: npx prisma migrate deploy

CREATE TYPE "CardModeration" AS ENUM ('CLEAR', 'HIDDEN', 'REMOVED');
CREATE TYPE "CardReportStatus" AS ENUM ('OPEN', 'DISMISSED', 'REMOVED');

ALTER TABLE "Card" ADD COLUMN "moderation" "CardModeration" NOT NULL DEFAULT 'CLEAR';
ALTER TABLE "User" ADD COLUMN "termsAcceptedAt" TIMESTAMP(3);

CREATE TABLE "CardReport" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "userId" TEXT,
    "deviceId" TEXT,
    "ipHash" TEXT,
    "status" "CardReportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "CardReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CardReport_cardId_status_idx" ON "CardReport"("cardId", "status");
CREATE INDEX "CardReport_ipHash_createdAt_idx" ON "CardReport"("ipHash", "createdAt");
CREATE INDEX "CardReport_deviceId_createdAt_idx" ON "CardReport"("deviceId", "createdAt");
CREATE INDEX "CardReport_userId_createdAt_idx" ON "CardReport"("userId", "createdAt");
CREATE INDEX "CardReport_status_createdAt_idx" ON "CardReport"("status", "createdAt");

ALTER TABLE "CardReport" ADD CONSTRAINT "CardReport_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("cardId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CardReport" ADD CONSTRAINT "CardReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
