import type { SystemRole } from "@prisma/client";

export const ROLE_LABELS: Record<SystemRole, string> = {
  ADMIN: "Administrator",
  EVENT_PLANNER: "Eventplaner",
  EVENT_ADMIN: "Event-Admin",
  HELPER: "Helfer",
};
export const roleLabel = (role: string) => (ROLE_LABELS as Record<string, string>)[role] ?? role;
