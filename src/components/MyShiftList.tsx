"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MonthGroups } from "@/components/MonthGroups";
import { refreshNotifications } from "@/components/Notifications";
import type { MyShift, MyShiftState } from "@/lib/my-shifts";

const STATE: Record<MyShiftState, { label: string; className: string }> = {
  confirmed: {
    label: "Zugesagt",
    className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100",
  },
  requested: { label: "Bitte antworten", className: "bg-brand-yellow text-brand-ink" },
  waiting: {
    label: "Wartet auf Freigabe",
    className: "bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-slate-100",
  },
};

function countLabel(shifts: MyShift[]): string {
  const open = shifts.filter((s) => s.state === "requested").length;
  const total = shifts.length === 1 ? "1 Schicht" : `${shifts.length} Schichten`;
  return open > 0 ? `${total}, ${open} unbeantwortet` : total;
}

/** Eigene Schichten nach Jahr und Monat; mit `compact` ohne Gruppen und Aktionen, für die Übersicht im Dashboard. */
export function MyShiftList({ shifts, compact = false }: { shifts: MyShift[]; compact?: boolean }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(shift: MyShift, decision: "accept" | "decline") {
    if (
      decision === "decline" &&
      !confirm(shift.state === "waiting" ? "Anfrage wirklich zurückziehen?" : "Möchtest du diese Schicht wirklich absagen?")
    ) {
      return;
    }
    setBusyId(shift.slotId);
    setError(null);
    try {
      const r = await fetch(`/api/slots/${shift.slotId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ decision }),
      });
      if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Speichern fehlgeschlagen.");
      router.refresh();
      refreshNotifications();
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setBusyId(null);
    }
  }

  const list = (items: MyShift[]) => (
    <ul className="divide-y divide-slate-200 dark:divide-slate-700">
      {items.map((s) => (
        <li
          key={s.slotId}
          className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 break-words text-sm">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {s.slot.date}, {s.slot.time}
            </p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-400">
              <Link href={`/events/${s.eventId}/schichtplan`} className="font-medium underline">
                {s.eventName}
              </Link>{" "}
              · {s.slot.area} · {s.slot.shift}
            </p>
            {!compact && s.hint && <p className="mt-0.5 text-slate-600 dark:text-slate-400">{s.hint}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE[s.state].className}`}>
              {STATE[s.state].label}
            </span>
            {!compact && s.state === "requested" && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => respond(s, "accept")}
                className="btn-primary"
              >
                Zusagen
              </button>
            )}
            {!compact && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => respond(s, "decline")}
                className="btn-secondary"
              >
                {s.state === "waiting" ? "Zurückziehen" : "Absagen"}
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {error && (
        <p role="alert" className="mb-4 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}
      {compact ? (
        list(shifts)
      ) : (
        <MonthGroups
          items={shifts}
          dateOf={(s) => s.day}
          storageKey="my-shifts-open"
          countLabel={countLabel}
          renderItems={list}
        />
      )}
    </>
  );
}
