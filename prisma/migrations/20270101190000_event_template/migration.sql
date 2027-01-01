-- Vorlagen für wiederkehrende Veranstaltungen (Tage, Bereiche, Stationen, Schichten, Plätze; keine Helfer)
CREATE TABLE "EventTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startWeekday" INTEGER NOT NULL,
    "days" JSONB NOT NULL,
    "lastUsedFor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventTemplate_name_key" ON "EventTemplate"("name");
