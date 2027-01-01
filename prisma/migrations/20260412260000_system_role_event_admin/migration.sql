-- Event-Admin: eigene Events planen ohne globale Admin-Rechte
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'SystemRole' AND e.enumlabel = 'EVENT_ADMIN'
  ) THEN
    ALTER TYPE "SystemRole" ADD VALUE 'EVENT_ADMIN';
  END IF;
END $$;

INSERT INTO "RolePermission" ("role", "permission") VALUES
  ('EVENT_ADMIN', 'EVENTS_CREATE'),
  ('EVENT_ADMIN', 'EVENT_DISPOSITION_EDIT')
ON CONFLICT DO NOTHING;
