-- One look per deck. Deleting the look clears the deck.
-- Additive: a nullable column, an index, and a foreign key.
-- No existing row is rewritten. Apply from play/ before the app that reads
-- Deck.ownSkinId is deployed:
--   npx prisma migrate deploy

ALTER TABLE "Deck" ADD COLUMN "ownSkinId" TEXT;

CREATE INDEX "Deck_ownSkinId_idx" ON "Deck"("ownSkinId");

ALTER TABLE "Deck" ADD CONSTRAINT "Deck_ownSkinId_fkey" FOREIGN KEY ("ownSkinId") REFERENCES "OwnSkin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
