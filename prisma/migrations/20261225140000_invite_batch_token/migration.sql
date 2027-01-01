-- Mehrere Schichten einer Anfrage-Mail teilen sich einen Antwort-Link.
ALTER TABLE "SlotCompetingInvite" ADD COLUMN "batchToken" TEXT;
CREATE INDEX "SlotCompetingInvite_batchToken_idx" ON "SlotCompetingInvite"("batchToken");
