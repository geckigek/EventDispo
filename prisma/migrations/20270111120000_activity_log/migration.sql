-- Namen stehen als Text in der Zeile, damit sie nach dem Umbenennen oder Löschen noch stimmen.
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "via" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorVolunteerId" TEXT,
    "personName" TEXT,
    "personVolunteerId" TEXT,
    "shift" TEXT,
    "details" TEXT,
    "eventId" TEXT,
    "eventName" TEXT,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");
CREATE INDEX "ActivityLog_eventId_createdAt_idx" ON "ActivityLog"("eventId", "createdAt");
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
