/*
  Warnings:

  - You are about to alter the column `scoreNiveaux` on the `Setup` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Setup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "paire" TEXT NOT NULL,
    "cassureH1" BOOLEAN NOT NULL,
    "smtM5" BOOLEAN NOT NULL,
    "patternM5" TEXT NOT NULL,
    "scoreNiveaux" REAL NOT NULL,
    "dxyAligned" BOOLEAN NOT NULL DEFAULT false,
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
INSERT INTO "new_Setup" ("cassureH1", "createdAt", "d1Active", "d1Type", "date", "entry", "h1Active", "h1Type", "h4Active", "h4Type", "id", "paire", "patternM5", "riskPercent", "rrRatio", "scoreNiveaux", "session", "sl", "smtM5", "status", "tp") SELECT "cassureH1", "createdAt", "d1Active", "d1Type", "date", "entry", "h1Active", "h1Type", "h4Active", "h4Type", "id", "paire", "patternM5", "riskPercent", "rrRatio", "scoreNiveaux", "session", "sl", "smtM5", "status", "tp" FROM "Setup";
DROP TABLE "Setup";
ALTER TABLE "new_Setup" RENAME TO "Setup";
CREATE INDEX "Setup_date_idx" ON "Setup"("date");
CREATE INDEX "Setup_session_idx" ON "Setup"("session");
CREATE INDEX "Setup_paire_idx" ON "Setup"("paire");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
