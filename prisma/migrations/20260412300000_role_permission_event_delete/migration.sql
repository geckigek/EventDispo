-- Nach Commit von EVENT_DELETE: Standardrecht für Event-Admin
INSERT INTO "RolePermission" ("role", "permission")
VALUES ('EVENT_ADMIN', 'EVENT_DELETE')
ON CONFLICT ("role", "permission") DO NOTHING;
