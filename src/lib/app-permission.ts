import { AppPermission } from "@prisma/client";

export { CONFIGURABLE_ROLES, type ConfigurableRole } from "@/lib/configurable-roles";

export const ALL_APP_PERMISSIONS: AppPermission[] = [
  AppPermission.VOLUNTEERS_POOL_VIEW,
  AppPermission.VOLUNTEERS_POOL_MANAGE,
  AppPermission.VOLUNTEERS_POOL_IMPORT,
  AppPermission.EVENTS_CREATE,
  AppPermission.EVENT_DISPOSITION_EDIT,
  AppPermission.EVENT_DELETE,
];

export const PERMISSION_LABELS: Record<AppPermission, string> = {
  VOLUNTEERS_POOL_VIEW: "Helfer-Pool einsehen",
  VOLUNTEERS_POOL_MANAGE: "Helfer-Pool bearbeiten / anlegen",
  VOLUNTEERS_POOL_IMPORT: "Helfer importieren (Excel, YAML)",
  EVENTS_CREATE: "Veranstaltungen anlegen",
  EVENT_DISPOSITION_EDIT: "Disposition & Schichtplan bearbeiten (alle Events)",
  EVENT_DELETE: "Veranstaltungen löschen (eigene Events)",
};

