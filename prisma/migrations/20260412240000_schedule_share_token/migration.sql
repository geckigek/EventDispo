-- Spalte nur anlegen, falls sie (z. B. nach manuellem Versuch) noch fehlt
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Event' AND column_name = 'scheduleShareToken'
  ) THEN
    ALTER TABLE "Event" ADD COLUMN "scheduleShareToken" TEXT;
  END IF;
END $$;

-- Eindeutiger Index (idempotent)
CREATE UNIQUE INDEX IF NOT EXISTS "Event_scheduleShareToken_key" ON "Event"("scheduleShareToken");
