-- CreateTable
CREATE TABLE "FavouriteTrack" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FavouriteTrack_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FavouriteTrack_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Copy existing favourites in insertion order
INSERT INTO "FavouriteTrack" ("id", "userId", "trackId", "position", "addedAt")
SELECT
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    "B",
    "A",
    ROW_NUMBER() OVER (PARTITION BY "B" ORDER BY "rowid") - 1,
    strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')
FROM "_FavouriteTracks";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "_FavouriteTracks";
PRAGMA foreign_keys=on;

-- CreateIndex
CREATE INDEX "FavouriteTrack_userId_position_idx" ON "FavouriteTrack"("userId", "position");

-- CreateIndex
CREATE INDEX "FavouriteTrack_trackId_idx" ON "FavouriteTrack"("trackId");

-- CreateIndex
CREATE UNIQUE INDEX "FavouriteTrack_userId_trackId_key" ON "FavouriteTrack"("userId", "trackId");
