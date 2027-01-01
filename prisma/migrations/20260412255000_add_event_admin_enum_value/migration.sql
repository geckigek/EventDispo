-- Eigene Migration, weil PostgreSQL neue Enum-Werte erst nach dem Commit nutzen kann (Fehler 55P04).
-- 20260412260000_system_role_event_admin verwendet EVENT_ADMIN direkt in einem INSERT.
ALTER TYPE "SystemRole" ADD VALUE IF NOT EXISTS 'EVENT_ADMIN';
