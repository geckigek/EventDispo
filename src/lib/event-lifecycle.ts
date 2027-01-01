import { EventLifecycleStatus } from "@prisma/client";

export const EVENT_LIFECYCLE_LABELS: Record<EventLifecycleStatus, string> = {
  PLANNING: "In Planung",
  REGISTRATION_OPEN: "Anmeldung offen",
  PLANNING_COMPLETE: "Planung abgeschlossen",
  SCHEDULES_SENT: "Pläne verschickt",
  EVENT_COMPLETED: "Event abgeschlossen",
};

/** Status-Badge (hell/dunkel), konsistent in Listen und Event-Übersicht. */
export const EVENT_LIFECYCLE_BADGE_CLASS: Record<EventLifecycleStatus, string> = {
  PLANNING:
    "bg-amber-100 text-amber-950 ring-1 ring-inset ring-amber-400/70 dark:bg-amber-950/60 dark:text-amber-100 dark:ring-amber-500/45",
  REGISTRATION_OPEN:
    "bg-emerald-100 text-emerald-950 ring-1 ring-inset ring-emerald-400/70 dark:bg-emerald-950/55 dark:text-emerald-100 dark:ring-emerald-500/45",
  PLANNING_COMPLETE:
    "bg-sky-100 text-sky-950 ring-1 ring-inset ring-sky-400/70 dark:bg-sky-950/55 dark:text-sky-100 dark:ring-sky-500/45",
  SCHEDULES_SENT:
    "bg-violet-100 text-violet-950 ring-1 ring-inset ring-violet-400/70 dark:bg-violet-950/55 dark:text-violet-100 dark:ring-violet-500/45",
  EVENT_COMPLETED:
    "bg-slate-200 text-slate-900 ring-1 ring-inset ring-slate-400/70 dark:bg-slate-600 dark:text-slate-50 dark:ring-slate-500/50",
};

/** Primäraktion „Weiter zu …“ – Farbe entspricht dem Ziel-Status (Dark: deckende Fläche + heller Text). */
export const EVENT_LIFECYCLE_NEXT_ACTION_CLASS: Partial<Record<EventLifecycleStatus, string>> = {
  [EventLifecycleStatus.REGISTRATION_OPEN]:
    "border-emerald-400/80 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-400 dark:bg-emerald-900 dark:text-emerald-50 dark:hover:bg-emerald-800",
  [EventLifecycleStatus.PLANNING_COMPLETE]:
    "border-sky-400/80 bg-sky-50 text-sky-950 hover:bg-sky-100 dark:border-sky-400 dark:bg-sky-900 dark:text-sky-50 dark:hover:bg-sky-800",
  [EventLifecycleStatus.EVENT_COMPLETED]:
    "border-slate-400/80 bg-slate-100 text-slate-900 hover:bg-slate-200 dark:border-slate-500 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600",
};

/** Aktuelle Veranstaltungen (alles außer abgeschlossen). */
export function isActiveLifecycleStatus(s: EventLifecycleStatus): boolean {
  return s !== EventLifecycleStatus.EVENT_COMPLETED;
}

export function isRegistrationPhaseOpen(s: EventLifecycleStatus): boolean {
  return s === EventLifecycleStatus.REGISTRATION_OPEN;
}

/** Manuell durch Event-Admin / System-Admin setzbar. */
export function canTransitionLifecycleManually(
  from: EventLifecycleStatus,
  to: EventLifecycleStatus,
): boolean {
  return from === to || manualLifecycleTargets(from).includes(to);
}

const LIFECYCLE_ORDER: EventLifecycleStatus[] = [
  EventLifecycleStatus.PLANNING,
  EventLifecycleStatus.REGISTRATION_OPEN,
  EventLifecycleStatus.PLANNING_COMPLETE,
  EventLifecycleStatus.SCHEDULES_SENT,
  EventLifecycleStatus.EVENT_COMPLETED,
];

/** Frühere Stati, auf die die Planung zurücksetzen darf; der direkt vorherige zuerst. */
export function earlierLifecycleStatuses(from: EventLifecycleStatus): EventLifecycleStatus[] {
  return LIFECYCLE_ORDER.slice(0, LIFECYCLE_ORDER.indexOf(from)).reverse();
}

/** Was ein Zurücksetzen auf diesen Status bewirkt (für die Rückfrage). */
export const EVENT_LIFECYCLE_REVERT_EFFECT: Partial<Record<EventLifecycleStatus, string>> = {
  [EventLifecycleStatus.PLANNING]: "Helfer können sich nicht mehr selbst für Schichten anmelden.",
  [EventLifecycleStatus.REGISTRATION_OPEN]: "Helfer können sich wieder selbst für Schichten anmelden.",
  [EventLifecycleStatus.PLANNING_COMPLETE]:
    "Die Selbstanmeldung bleibt geschlossen, die Rundmail mit dem Schichtplan kann erneut verschickt werden.",
  [EventLifecycleStatus.SCHEDULES_SENT]: "Die Veranstaltung gilt wieder als aktuell.",
};

/** Nach Versand der Rundmail (Schichtplan an Kader). */
export function shouldSetSchedulesSentAfterAnnounce(from: EventLifecycleStatus): boolean {
  return from === EventLifecycleStatus.PLANNING_COMPLETE;
}

/** Nächste Stati, die ein Event-Admin manuell setzen darf. */
export function manualLifecycleTargets(from: EventLifecycleStatus): EventLifecycleStatus[] {
  const map: Partial<Record<EventLifecycleStatus, EventLifecycleStatus[]>> = {
    [EventLifecycleStatus.PLANNING]: [EventLifecycleStatus.REGISTRATION_OPEN],
    [EventLifecycleStatus.REGISTRATION_OPEN]: [EventLifecycleStatus.PLANNING_COMPLETE],
    [EventLifecycleStatus.SCHEDULES_SENT]: [EventLifecycleStatus.EVENT_COMPLETED],
  };
  return map[from] ?? [];
}
