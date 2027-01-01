-- Enum idempotent (falls bereits vorhanden)
DO $$ BEGIN
  CREATE TYPE "AppPermission" AS ENUM (
    'VOLUNTEERS_POOL_VIEW',
    'VOLUNTEERS_POOL_MANAGE',
    'VOLUNTEERS_POOL_IMPORT',
    'EVENTS_CREATE',
    'EVENT_DISPOSITION_EDIT'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "AppSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "menuLogoPath" TEXT,
    "faviconPath" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RolePermission" (
    "role" "SystemRole" NOT NULL,
    "permission" "AppPermission" NOT NULL,
    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("role","permission")
);

INSERT INTO "AppSettings" ("id", "updatedAt")
VALUES ('default', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "RolePermission" ("role", "permission") VALUES
  ('EVENT_PLANNER', 'VOLUNTEERS_POOL_VIEW'),
  ('EVENT_PLANNER', 'VOLUNTEERS_POOL_MANAGE'),
  ('EVENT_PLANNER', 'VOLUNTEERS_POOL_IMPORT'),
  ('EVENT_PLANNER', 'EVENTS_CREATE'),
  ('EVENT_PLANNER', 'EVENT_DISPOSITION_EDIT')
ON CONFLICT DO NOTHING;
