/** Aktionen im Protokoll. Neue Einträge nur hier ergänzen, die Filter bauen sich daraus auf. */
export const ACTIVITY_GROUPS = {
  shift: {
    label: "Schichten",
    actions: {
      "shift.assigned": "Eingeteilt",
      "shift.unassigned": "Ausgetragen",
      "shift.request_sent": "Anfrage verschickt",
      "shift.group_request_sent": "Anfrage an mehrere verschickt",
      "shift.accepted": "Zugesagt",
      "shift.declined": "Abgesagt",
      "shift.confirmed_by_planner": "Mündliche Zusage eingetragen",
      "shift.requested": "Schicht angefragt",
      "shift.request_withdrawn": "Anfrage zurückgezogen",
      "shift.request_approved": "Anfrage zugesagt",
      "shift.request_rejected": "Anfrage abgelehnt",
      "shift.dropped": "Schicht entfallen",
      "shift.availability": "Andere Zeiten angegeben",
    },
  },
  event: {
    label: "Veranstaltung",
    actions: {
      "event.created": "Veranstaltung angelegt",
      "event.updated": "Veranstaltung geändert",
      "event.status": "Status geändert",
      "event.published": "Schichtplan freigegeben",
      "event.unpublished": "Freigabe zurückgenommen",
      "event.structure": "Struktur geändert",
      "event.info_mail": "Infomail verschickt",
      "event.ai_proposal": "Vorschlag einer KI abgelegt",
      "event.deleted": "Veranstaltung gelöscht",
    },
  },
  auth: {
    label: "Anmeldung",
    actions: {
      "auth.login": "Angemeldet",
      "auth.login_failed": "Anmeldung fehlgeschlagen",
      "auth.logout": "Abgemeldet",
      "auth.password_reset": "Passwort per Link neu gesetzt",
      "auth.profile": "Eigenes Konto geändert",
    },
  },
  volunteer: {
    label: "Helfer-Pool",
    actions: {
      "volunteer.created": "Helfer angelegt",
      "volunteer.updated": "Helfer geändert",
      "volunteer.deleted": "Helfer gelöscht",
      "volunteer.imported": "Helfer importiert",
      "volunteer.exported": "Helfer exportiert",
    },
  },
  catalog: {
    label: "Vorlagen & Stationen",
    actions: {
      "catalog.template_saved": "Vorlage gespeichert",
      "catalog.template_deleted": "Vorlage gelöscht",
      "catalog.station_saved": "Station gespeichert",
      "catalog.station_deleted": "Station gelöscht",
    },
  },
  admin: {
    label: "Administration",
    actions: {
      "admin.user_created": "Benutzer angelegt",
      "admin.user_updated": "Benutzer geändert",
      "admin.user_password": "Passwort eines Benutzers gesetzt",
      "admin.user_linked": "Konto mit Helfer verknüpft",
      "admin.user_unlinked": "Verknüpfung gelöst",
      "admin.permissions": "Rollen & Rechte geändert",
      "admin.settings": "Einstellungen geändert",
      "admin.ai_access": "KI-Zugang geändert",
    },
  },
} as const;

type Groups = typeof ACTIVITY_GROUPS;
export type ActivityGroup = keyof Groups;
export type ActivityAction = { [G in ActivityGroup]: keyof Groups[G]["actions"] }[ActivityGroup];

const LABELS: Record<string, string> = Object.assign({}, ...Object.values(ACTIVITY_GROUPS).map((g) => g.actions));
export const activityLabel = (action: string) => LABELS[action] ?? action;

/** Gruppen, die es auch im Protokoll einer einzelnen Veranstaltung gibt */
export const EVENT_ACTIVITY_GROUPS: ActivityGroup[] = ["shift", "event"];

export type ActivityVia = "app" | "link" | "system" | "ai";

export type ActivityRow = {
  id: string;
  createdAt: string;
  action: string;
  via: ActivityVia;
  actorName: string;
  personName: string | null;
  shift: string | null;
  details: string | null;
  eventName: string | null;
  /** Fehlt, wenn die Veranstaltung gelöscht wurde */
  eventId: string | null;
};
export type ActivityPage = { rows: ActivityRow[]; next: string | null };
