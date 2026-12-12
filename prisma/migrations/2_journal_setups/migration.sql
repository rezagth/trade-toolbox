-- AlterTable
ALTER TABLE "trades" ADD COLUMN "comment" TEXT;

-- CreateTable
CREATE TABLE "journal_setups" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "color" TEXT,
    "description" TEXT,
    "checklist" JSONB NOT NULL DEFAULT '[]',
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journal_setups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "journal_setups_user_id_name_key" ON "journal_setups"("user_id", "name");

-- AddForeignKey
ALTER TABLE "journal_setups" ADD CONSTRAINT "journal_setups_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
