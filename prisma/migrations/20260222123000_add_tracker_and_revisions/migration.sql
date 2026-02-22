-- CreateTable
CREATE TABLE "tracker" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date_time" TIMESTAMP(3) NOT NULL,
    "session" TEXT NOT NULL,
    "cassure_dr" TEXT NOT NULL,
    "smt" BOOLEAN NOT NULL,
    "pattern" TEXT NOT NULL,
    "niveau" TEXT,
    "resultat" TEXT NOT NULL,
    "commentaire" TEXT,
    "screenshot_base64" TEXT,
    "trade_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracker_revisions" (
    "id" TEXT NOT NULL,
    "tracker_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tracker_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tracker_user_id_idx" ON "tracker"("user_id");
CREATE INDEX "tracker_user_id_date_time_idx" ON "tracker"("user_id", "date_time");
CREATE INDEX "tracker_user_id_session_idx" ON "tracker"("user_id", "session");
CREATE INDEX "tracker_user_id_pattern_idx" ON "tracker"("user_id", "pattern");
CREATE INDEX "tracker_user_id_resultat_idx" ON "tracker"("user_id", "resultat");

-- CreateIndex
CREATE UNIQUE INDEX "tracker_revisions_tracker_id_version_key" ON "tracker_revisions"("tracker_id", "version");
CREATE INDEX "tracker_revisions_tracker_id_created_at_idx" ON "tracker_revisions"("tracker_id", "created_at");
CREATE INDEX "tracker_revisions_user_id_created_at_idx" ON "tracker_revisions"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "tracker" ADD CONSTRAINT "tracker_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tracker_revisions" ADD CONSTRAINT "tracker_revisions_tracker_id_fkey" FOREIGN KEY ("tracker_id") REFERENCES "tracker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tracker_revisions" ADD CONSTRAINT "tracker_revisions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
