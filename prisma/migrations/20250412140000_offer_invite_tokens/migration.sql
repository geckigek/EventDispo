-- AlterTable
ALTER TABLE "OfferBundle" ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- AlterTable: token + expiresAt for competing invites
ALTER TABLE "SlotCompetingInvite" ADD COLUMN "token" TEXT;
ALTER TABLE "SlotCompetingInvite" ADD COLUMN "expiresAt" TIMESTAMP(3);

UPDATE "SlotCompetingInvite" SET "token" = md5(random()::text || clock_timestamp()::text || "id") WHERE "token" IS NULL;

ALTER TABLE "SlotCompetingInvite" ALTER COLUMN "token" SET NOT NULL;

CREATE UNIQUE INDEX "SlotCompetingInvite_token_key" ON "SlotCompetingInvite"("token");
