/** Rollen mit konfigurierbaren AppPermission-Einträgen (ADMIN hat implizit alles). */
export const CONFIGURABLE_ROLES = ["EVENT_PLANNER", "EVENT_ADMIN", "HELPER"] as const;
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number];
