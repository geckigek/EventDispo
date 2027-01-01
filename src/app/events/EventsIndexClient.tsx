"use client";

import Link from "next/link";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LinkRow } from "@/components/LinkRow";
import { EVENT_LIFECYCLE_BADGE_CLASS, EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import type { EventLifecycleStatus } from "@prisma/client";

type EventRow = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  lifecycleStatus: EventLifecycleStatus;
  schedulePublishedAt: string | null;
  _count: { days: number };
};

export default function EventsIndexClient({
  title,
  scope,
}: {
  title: string;
  scope: "active" | "past";
}) {
  const router = useRouter();
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [poolCount, setPoolCount] = useState<number | null>(null);
  const [canManageVolunteers, setCanManageVolunteers] = useState(false);
  const [canCreateEvent, setCanCreateEvent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [meR, evR] = await Promise.all([
        fetch("/api/auth/me", { credentials: "include" }),
        fetch(`/api/events?scope=${scope}`, { credentials: "include" }),
      ]);
      if (evR.status === 401) {
        router.push("/login");
        return;
      }
      if (!evR.ok) {
        setErr("Konnte Veranstaltungen nicht laden.");
        return;
      }
      const me = await meR.json().catch(() => ({}));
      const perms: string[] = Array.isArray(me?.user?.permissions) ? me.user.permissions : [];
      setCanManageVolunteers(perms.includes("VOLUNTEERS_POOL_VIEW"));
      setCanCreateEvent(perms.includes("EVENTS_CREATE"));

      const data = await evR.json();
      setEvents(data.events);
      setPoolCount(typeof data.volunteerPoolCount === "number" ? data.volunteerPoolCount : null);
    })();
  }, [router, scope]);

  if (events === null && !err) {
    return <p className="text-slate-600 dark:text-slate-400">Lade Veranstaltungen…</p>;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h1>
          {canManageVolunteers && poolCount !== null && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Globaler Helfer-Pool: <strong className="text-slate-800 dark:text-slate-200">{poolCount}</strong>{" "}
              {poolCount === 1 ? "Person" : "Personen"}
              <>
                {" "}
                ·{" "}
                <Link href="/volunteers" className="text-brand-blue hover:underline dark:text-sky-400">
                  Helfer verwalten
                </Link>
              </>
            </p>
          )}
        </div>
        {scope === "active" && canCreateEvent && (
          <Link
            href="/events/new"
            className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047d6]"
          >
            Neues Event
          </Link>
        )}
      </div>
      {err && <p className="mt-4 text-red-600 dark:text-red-400">{err}</p>}
      {events && (
        <div className="panel mt-6">
          {events.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {scope === "past"
                ? "Keine vergangenen Veranstaltungen."
                : canCreateEvent
                  ? "Noch keine aktuellen Veranstaltungen. Lege oben rechts ein neues Event an."
                  : "Noch keine aktuellen Veranstaltungen."}
            </p>
          ) : (
            <ul className="space-y-2">
              {events.map((ev) => (
                <li key={ev.id}>
                  <LinkRow
                    href={`/events/${ev.id}`}
                    icon="calendar"
                    title={ev.name}
                    description={`${format(new Date(ev.startDate), "d. MMM yyyy", { locale: de })} – ${format(new Date(ev.endDate), "d. MMM yyyy", { locale: de })} · ${ev._count.days} ${ev._count.days === 1 ? "Tag" : "Tage"}`}
                    badge={
                      <span className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                        {ev.schedulePublishedAt && (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Plan freigegeben
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${EVENT_LIFECYCLE_BADGE_CLASS[ev.lifecycleStatus]}`}
                        >
                          {EVENT_LIFECYCLE_LABELS[ev.lifecycleStatus]}
                        </span>
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
