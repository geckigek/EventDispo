import { EVENT_LIFECYCLE_BADGE_CLASS, EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import type { EventLifecycleStatus } from "@prisma/client";

/** Rechte Seite einer Veranstaltungszeile: Freigabe, offene Plätze (nur Planung) und Status */
export function EventRowBadge({
  status,
  openSlots,
  published,
}: {
  status: EventLifecycleStatus;
  /** fehlt ohne Plätze und für Helfer */
  openSlots?: number;
  published?: boolean;
}) {
  return (
    <span className="flex flex-col items-end gap-1 text-right sm:flex-row sm:items-center sm:gap-3">
      {published && (
        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Plan freigegeben</span>
      )}
      {openSlots !== undefined && (
        <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
          {openSlots === 0 ? "Alles verplant" : openSlots === 1 ? "1 Platz offen" : `${openSlots} Plätze offen`}
        </span>
      )}
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${EVENT_LIFECYCLE_BADGE_CLASS[status]}`}
      >
        {EVENT_LIFECYCLE_LABELS[status]}
      </span>
    </span>
  );
}
