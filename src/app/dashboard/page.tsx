import Link from "next/link";
import { redirect } from "next/navigation";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { AppPermission, SystemRole } from "@prisma/client";
import { EventRowBadge } from "@/components/EventRowBadge";
import { LinkRow } from "@/components/LinkRow";
import { MyShiftList } from "@/components/MyShiftList";
import { StaffingRings } from "@/components/StaffingRings";
import { getAppSession } from "@/lib/api-session";
import { loadDashboardData } from "@/lib/dashboard-data";
import { loadMyShifts } from "@/lib/my-shifts";
import { roleHasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

/** So viele eigene Schichten zeigt das Dashboard, alle stehen unter „Meine Schichten“. */
const DASHBOARD_SHIFTS = 3;

export default async function DashboardPage() {
  const session = await getAppSession();
  if (!session.user) {
    redirect("/login");
  }

  const [canCreateEvent, canPool, { events, staffing }, volunteer, myShifts] = await Promise.all([
    roleHasPermission(session.user.role, AppPermission.EVENTS_CREATE),
    roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_VIEW),
    loadDashboardData(session.user),
    prisma.volunteer.findUnique({ where: { userId: session.user.userId }, select: { id: true } }),
    loadMyShifts(session.user.userId),
  ]);
  const isHelper = session.user.role === SystemRole.HELPER;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Dashboard</h1>
        {canCreateEvent && (
          <Link href="/events/new" className="btn-primary">
            Neues Event
          </Link>
        )}
      </div>

      {volunteer && (isHelper || myShifts.length > 0) && (
        <section className="panel">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Meine nächsten Schichten</h2>
            {myShifts.length > 0 && (
              <Link href="/meine-schichten" className="text-sm font-medium text-slate-900 underline dark:text-slate-100">
                {myShifts.length > DASHBOARD_SHIFTS ? `Alle ${myShifts.length} ansehen` : "Ansehen und antworten"}
              </Link>
            )}
          </div>
          {myShifts.length > 0 ? (
            <MyShiftList shifts={myShifts.slice(0, DASHBOARD_SHIFTS)} compact />
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Du hast gerade keine kommenden Schichten. Freie Schichten findest du bei den Veranstaltungen.
            </p>
          )}
        </section>
      )}

      <div className={`panel grid grid-cols-1 gap-10 ${staffing ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
        {staffing && (
          <section>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Besetzung</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Alle aktuellen Veranstaltungen, ohne allgemeinen Auf- und Abbau
            </p>
            {staffing.total === 0 ? (
              <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
                Noch keine Schichtplätze angelegt. Bereiche und Schichten legst du in den Einstellungen einer
                Veranstaltung an.
              </p>
            ) : (
              <StaffingRings staffing={staffing} className="mt-6 space-y-8" />
            )}
          </section>
        )}

        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Nächste Veranstaltungen</h2>
            {events.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Keine aktuellen Veranstaltungen.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {events.map((ev) => (
                  <li key={ev.id}>
                    <LinkRow
                      href={`/events/${ev.id}`}
                      icon="calendar"
                      title={ev.name}
                      description={`${format(ev.startDate, "d. MMM", { locale: de })} – ${format(ev.endDate, "d. MMM yyyy", { locale: de })}`}
                      badge={<EventRowBadge status={ev.lifecycleStatus} openSlots={ev.openSlots} />}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Schnellzugriff</h2>
            <ul className="mt-4 space-y-2">
              <li>
                <LinkRow
                  href="/events"
                  icon="calendar"
                  title="Alle Veranstaltungen"
                  description="Aktuelle und vergangene Events"
                />
              </li>
              {canPool && (
                <li>
                  <LinkRow
                    href="/volunteers"
                    icon="users"
                    title="Helfer-Pool"
                    description="Personen anlegen, importieren und bearbeiten"
                  />
                </li>
              )}
            </ul>
          </section>
        </div>
      </div>

      {isHelper && !volunteer && (
        <div className="panel">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Noch kein Helfer-Eintrag</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Dein Konto ist noch keinem Helfer-Eintrag zugeordnet. Bitte wende dich an die Planung, damit du dich für
            Schichten anmelden kannst.
          </p>
        </div>
      )}
    </div>
  );
}
