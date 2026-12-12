/*
  Warnings:

  - You are about to drop the column `email` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `role` on the `User` table. All the data in the column will be lost.
  - Added the required column `password` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `username` to the `User` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Setup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "paire" TEXT NOT NULL,
    "cassureH1" BOOLEAN NOT NULL,
    "smtM5" BOOLEAN NOT NULL,
    "patternM5" TEXT NOT NULL,
    "scoreNiveaux" REAL NOT NULL,
    "dxyAligned" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT,
    "notes" TEXT,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Setup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Setup" ("cassureH1", "createdAt", "d1Active", "d1Type", "date", "dxyAligned", "entry", "h1Active", "h1Type", "h4Active", "h4Type", "id", "notes", "paire", "patternM5", "riskPercent", "rrRatio", "scoreNiveaux", "session", "sl", "smtM5", "status", "tags", "tp") SELECT "cassureH1", "createdAt", "d1Active", "d1Type", "date", "dxyAligned", "entry", "h1Active", "h1Type", "h4Active", "h4Type", "id", "notes", "paire", "patternM5", "riskPercent", "rrRatio", "scoreNiveaux", "session", "sl", "smtM5", "status", "tags", "tp" FROM "Setup";
DROP TABLE "Setup";
ALTER TABLE "new_Setup" RENAME TO "Setup";
CREATE INDEX "Setup_userId_idx" ON "Setup"("userId");
CREATE INDEX "Setup_date_idx" ON "Setup"("date");
CREATE INDEX "Setup_session_idx" ON "Setup"("session");
CREATE INDEX "Setup_paire_idx" ON "Setup"("paire");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_User" ("createdAt", "id", "isActive", "name", "updatedAt") SELECT "createdAt", "id", "isActive", "name", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
