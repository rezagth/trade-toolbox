-- CreateTable
CREATE TABLE "Setup" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "paire" TEXT NOT NULL,
    "cassureH1" BOOLEAN NOT NULL,
    "smtM5" BOOLEAN NOT NULL,
    "patternM5" TEXT NOT NULL,
    "scoreNiveaux" DOUBLE PRECISION NOT NULL,
    "dxyAligned" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT,
    "notes" TEXT,
    "entry" DOUBLE PRECISION NOT NULL,
    "sl" DOUBLE PRECISION NOT NULL,
    "tp" DOUBLE PRECISION NOT NULL,
    "riskPercent" DOUBLE PRECISION NOT NULL,
    "rrRatio" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL,
    "h1Active" BOOLEAN NOT NULL,
    "h1Type" TEXT NOT NULL,
    "h4Active" BOOLEAN NOT NULL,
    "h4Type" TEXT NOT NULL,
    "d1Active" BOOLEAN NOT NULL,
    "d1Type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Setup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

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
    "post_mortem" TEXT,
    "plan_respected" BOOLEAN,
    "entry_quality" INTEGER,
    "playbook_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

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

-- CreateTable
CREATE TABLE "cache_entries" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cache_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "playbooks" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "conditions" JSONB NOT NULL,
    "entry_setup" TEXT NOT NULL,
    "sl_logic" TEXT NOT NULL,
    "tp_logic" TEXT NOT NULL,
    "tags" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "playbooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_notes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mood" TEXT,
    "lessons" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_balance" DOUBLE PRECISION NOT NULL DEFAULT 10000,
    "risk_per_trade" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "daily_limit_pct" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "weekly_limit_pct" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "max_trades_day" INTEGER NOT NULL DEFAULT 3,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "risk_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trading_rules" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trading_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "war_room" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "eurusd_bias" TEXT,
    "gbpusd_bias" TEXT,
    "key_levels" TEXT,
    "rules_checked" JSONB NOT NULL DEFAULT '[]',
    "sleep_score" INTEGER,
    "focus_score" INTEGER,
    "stress_score" INTEGER,
    "decision" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "war_room_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Setup_userId_idx" ON "Setup"("userId");

-- CreateIndex
CREATE INDEX "Setup_userId_deletedAt_idx" ON "Setup"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "Setup_date_idx" ON "Setup"("date");

-- CreateIndex
CREATE INDEX "Setup_session_idx" ON "Setup"("session");

-- CreateIndex
CREATE INDEX "Setup_paire_idx" ON "Setup"("paire");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- CreateIndex
CREATE INDEX "tracker_user_id_idx" ON "tracker"("user_id");

-- CreateIndex
CREATE INDEX "tracker_user_id_deleted_at_idx" ON "tracker"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tracker_user_id_date_time_idx" ON "tracker"("user_id", "date_time");

-- CreateIndex
CREATE INDEX "tracker_user_id_session_idx" ON "tracker"("user_id", "session");

-- CreateIndex
CREATE INDEX "tracker_user_id_pattern_idx" ON "tracker"("user_id", "pattern");

-- CreateIndex
CREATE INDEX "tracker_user_id_resultat_idx" ON "tracker"("user_id", "resultat");

-- CreateIndex
CREATE UNIQUE INDEX "tracker_trade_id_key" ON "tracker"("trade_id");

-- CreateIndex
CREATE INDEX "tracker_revisions_tracker_id_created_at_idx" ON "tracker_revisions"("tracker_id", "created_at");

-- CreateIndex
CREATE INDEX "tracker_revisions_user_id_created_at_idx" ON "tracker_revisions"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "tracker_revisions_tracker_id_version_key" ON "tracker_revisions"("tracker_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "cache_entries_key_key" ON "cache_entries"("key");

-- CreateIndex
CREATE INDEX "playbooks_user_id_idx" ON "playbooks"("user_id");

-- CreateIndex
CREATE INDEX "playbooks_user_id_deleted_at_idx" ON "playbooks"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "daily_notes_user_id_idx" ON "daily_notes"("user_id");

-- CreateIndex
CREATE INDEX "daily_notes_user_id_date_idx" ON "daily_notes"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_notes_user_id_date_key" ON "daily_notes"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "risk_settings_user_id_key" ON "risk_settings"("user_id");

-- CreateIndex
CREATE INDEX "trading_rules_user_id_idx" ON "trading_rules"("user_id");

-- CreateIndex
CREATE INDEX "trading_rules_user_id_order_idx" ON "trading_rules"("user_id", "order");

-- CreateIndex
CREATE INDEX "war_room_user_id_idx" ON "war_room"("user_id");

-- CreateIndex
CREATE INDEX "war_room_user_id_date_idx" ON "war_room"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "war_room_user_id_date_session_key" ON "war_room"("user_id", "date", "session");

-- AddForeignKey
ALTER TABLE "Setup" ADD CONSTRAINT "Setup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracker" ADD CONSTRAINT "tracker_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracker" ADD CONSTRAINT "tracker_playbook_id_fkey" FOREIGN KEY ("playbook_id") REFERENCES "playbooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracker_revisions" ADD CONSTRAINT "tracker_revisions_tracker_id_fkey" FOREIGN KEY ("tracker_id") REFERENCES "tracker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracker_revisions" ADD CONSTRAINT "tracker_revisions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playbooks" ADD CONSTRAINT "playbooks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_notes" ADD CONSTRAINT "daily_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_settings" ADD CONSTRAINT "risk_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trading_rules" ADD CONSTRAINT "trading_rules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "war_room" ADD CONSTRAINT "war_room_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

