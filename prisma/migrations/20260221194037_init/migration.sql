-- CreateTable
CREATE TABLE "Setup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "paire" TEXT NOT NULL,
    "cassureH1" BOOLEAN NOT NULL,
    "smtM5" BOOLEAN NOT NULL,
    "patternM5" TEXT NOT NULL,
    "scoreNiveaux" INTEGER NOT NULL,
    "entry" REAL NOT NULL,
    "sl" REAL NOT NULL,
    "tp" REAL NOT NULL,
    "riskPercent" REAL NOT NULL,
    "rrRatio" REAL NOT NULL,
    "status" TEXT NOT NULL,
    "h1Active" BOOLEAN NOT NULL,
    "h1Type" TEXT NOT NULL,
    "h4Active" BOOLEAN NOT NULL,
    "h4Type" TEXT NOT NULL,
    "d1Active" BOOLEAN NOT NULL,
    "d1Type" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Setup_date_idx" ON "Setup"("date");

-- CreateIndex
CREATE INDEX "Setup_session_idx" ON "Setup"("session");

-- CreateIndex
CREATE INDEX "Setup_paire_idx" ON "Setup"("paire");
