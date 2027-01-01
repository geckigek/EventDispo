-- CreateEnum
CREATE TYPE "EventLifecycleStatus" AS ENUM ('PLANNING', 'REGISTRATION_OPEN', 'PLANNING_COMPLETE', 'SCHEDULES_SENT', 'EVENT_COMPLETED');

-- AlterEnum
ALTER TYPE "AppPermission" ADD VALUE 'EVENT_DELETE';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN "lifecycleStatus" "EventLifecycleStatus" NOT NULL DEFAULT 'PLANNING';

-- Hinweis: INSERT mit neuem AppPermission-Wert nicht in derselben Transaktion wie ADD VALUE (PostgreSQL).
-- Siehe Migration 20260412300000_role_permission_event_delete.
