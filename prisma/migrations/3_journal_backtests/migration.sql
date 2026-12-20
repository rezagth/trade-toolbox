-- AlterTable : biais de fond, order flow et note du setup sur chaque trade du journal
ALTER TABLE "trades" ADD COLUMN "htf_bias" TEXT;
ALTER TABLE "trades" ADD COLUMN "order_flow" TEXT;
ALTER TABLE "trades" ADD COLUMN "grade" TEXT;

-- CreateTable
CREATE TABLE "backtest_runs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "setup" TEXT,
    "symbol" TEXT,
    "timeframe" TEXT,
    "source" TEXT NOT NULL DEFAULT 'csv',
    "risk_amount" DOUBLE PRECISION,
    "r_mode" TEXT NOT NULL DEFAULT 'file',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "backtest_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backtest_trades" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "open_time" TIMESTAMP(3) NOT NULL,
    "close_time" TIMESTAMP(3),
    "open_price" DOUBLE PRECISION,
    "close_price" DOUBLE PRECISION,
    "profit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "r" DOUBLE PRECISION,
    "run_up" DOUBLE PRECISION,
    "drawdown" DOUBLE PRECISION,

    CONSTRAINT "backtest_trades_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "backtest_runs_user_id_idx" ON "backtest_runs"("user_id");

-- CreateIndex
CREATE INDEX "backtest_trades_run_id_open_time_idx" ON "backtest_trades"("run_id", "open_time");

-- AddForeignKey
ALTER TABLE "backtest_runs" ADD CONSTRAINT "backtest_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backtest_trades" ADD CONSTRAINT "backtest_trades_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "backtest_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
