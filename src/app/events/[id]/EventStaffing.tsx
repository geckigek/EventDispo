import Link from "next/link";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { StaffingRings } from "@/components/StaffingRings";
import { sumStaffing, type DayStaffing } from "@/lib/staffing";

/** Besetzung einer Veranstaltung, insgesamt und je Tag */
export function EventStaffing({ eventId, days }: { eventId: string; days: DayStaffing[] }) {
  return (
    <section className="panel">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Besetzung</h2>
        <Link
          href={`/events/${eventId}/${days.length ? "schichtplan" : "einstellungen"}`}
          className="text-sm font-medium text-slate-900 underline dark:text-slate-100"
        >
          {days.length ? "Zum Schichtplan" : "Schichten anlegen"}
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {days.length ? "Ohne allgemeinen Auf- und Abbau" : "Noch keine Schichtplätze angelegt."}
      </p>
      {days.length > 0 && (
        <StaffingRings staffing={sumStaffing(days)} className="mt-6 flex flex-wrap gap-x-16 gap-y-8" />
      )}
      {days.length > 1 && (
        <ul className="mt-6 divide-y divide-slate-200 border-t border-slate-200 text-sm dark:divide-slate-700 dark:border-slate-700">
          {days.map((d) => {
            const open = d.total - d.planned;
            return (
              <li key={d.eventDayId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {format(d.date, "EEEE, d. MMMM", { locale: de })}
                </span>
                <span className="tabular-nums text-slate-600 dark:text-slate-400">
                  {d.planned} von {d.total} verplant ·{" "}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {open === 0 ? "nichts offen" : `${open} offen`}
                  </strong>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
