-- AlterTable
ALTER TABLE "Setup" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "tracker" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Setup_userId_deletedAt_idx" ON "Setup"("userId", "deletedAt");
CREATE INDEX "tracker_user_id_deleted_at_idx" ON "tracker"("user_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "tracker_trade_id_key" ON "tracker"("trade_id");
