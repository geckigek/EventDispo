"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useState } from "react";
import {
  EVENT_LIFECYCLE_BADGE_CLASS,
  EVENT_LIFECYCLE_LABELS,
  EVENT_LIFECYCLE_NEXT_ACTION_CLASS,
  EVENT_LIFECYCLE_REVERT_EFFECT,
  earlierLifecycleStatuses,
  manualLifecycleTargets,
} from "@/lib/event-lifecycle";
import { LinkRow } from "@/components/LinkRow";
import type { EventPayload } from "./types";

export default function EventOverviewClient({
  event,
  canPlan,
  canManageLifecycle,
  canDeleteEvent,
}: {
  event: EventPayload;
  canPlan: boolean;
  canManageLifecycle: boolean;
  canDeleteEvent: boolean;
}) {
  const router = useRouter();
  const base = `/events/${event.id}`;
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const nextStatuses = manualLifecycleTargets(event.lifecycleStatus);
  const earlierStatuses = earlierLifecycleStatuses(event.lifecycleStatus);

  async function setLifecycle(next: EventPayload["lifecycleStatus"]) {
    setStatusMsg(null);
    setStatusBusy(true);
    try {
      const r = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ lifecycleStatus: next, lifecycleStatusFrom: event.lifecycleStatus }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setStatusMsg(data.error ?? "Status konnte nicht gespeichert werden.");
        return;
      }
      router.refresh();
    } finally {
      setStatusBusy(false);
    }
  }

  function revertLifecycle(to: EventPayload["lifecycleStatus"]) {
    const lines = [
      `Status auf „${EVENT_LIFECYCLE_LABELS[to]}“ zurücksetzen?`,
      EVENT_LIFECYCLE_REVERT_EFFECT[to],
      "Einteilungen und die Freigabe des Schichtplans bleiben unverändert. Bereits verschickte E-Mails werden nicht zurückgerufen.",
      canManageLifecycle ? null : "Weiterschalten kann danach nur ein Administrator.",
    ];
    if (window.confirm(lines.filter(Boolean).join("\n\n"))) void setLifecycle(to);
  }

  async function deleteEvent() {
    if (
      !window.confirm(
        "Diese Veranstaltung unwiderruflich löschen? Alle zugehörigen Daten (Tage, Disposition, Zuweisungen) gehen verloren.",
      )
    ) {
      return;
    }
    setDeleteBusy(true);
    try {
      const r = await fetch(`/api/events/${event.id}`, { method: "DELETE", credentials: "include" });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setStatusMsg(data.error ?? "Löschen fehlgeschlagen.");
        return;
      }
      router.push("/events");
      router.refresh();
    } finally {
      setDeleteBusy(false);
    }
  }

  const nextBtnBase =
    "rounded-lg border px-4 py-2 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{event.name}</h1>
        <p className="text-base text-slate-600 dark:text-slate-400">
          {format(new Date(event.startDate), "d. MMMM yyyy", { locale: de })} –{" "}
          {format(new Date(event.endDate), "d. MMMM yyyy", { locale: de })}
        </p>
        {event.description && (
          <p className="max-w-3xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">{event.description}</p>
        )}
      </header>

      <section
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800"
        aria-labelledby="event-status-heading"
      >
        <h2
          id="event-status-heading"
          className="text-sm font-semibold text-slate-900 dark:text-slate-100"
        >
          Ablauf &amp; Status
        </h2>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Aktueller Status</p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-semibold ${EVENT_LIFECYCLE_BADGE_CLASS[event.lifecycleStatus]}`}
            >
              {EVENT_LIFECYCLE_LABELS[event.lifecycleStatus]}
            </span>
          </div>

          {event.schedulePublishedAt ? (
            <div className="flex items-center gap-2 self-start rounded-xl border border-emerald-200/90 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/40 dark:text-emerald-100">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
                aria-hidden
              />
              Schichtplan für Helfer freigegeben
            </div>
          ) : (
            <div className="flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-900/50 dark:text-slate-400">
              <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden />
              Schichtplan noch nicht freigegeben
            </div>
          )}
        </div>

        {canManageLifecycle && nextStatuses.length > 0 && (
          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-600/80">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Nächster Schritt
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {nextStatuses.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={statusBusy}
                  onClick={() => void setLifecycle(s)}
                  className={`${nextBtnBase} ${EVENT_LIFECYCLE_NEXT_ACTION_CLASS[s] ?? "border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"}`}
                >
                  → {EVENT_LIFECYCLE_LABELS[s]}
                </button>
              ))}
            </div>
          </div>
        )}

        {canManageLifecycle && event.lifecycleStatus === "PLANNING_COMPLETE" && (
          <p className="mt-4 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:bg-sky-950/35 dark:text-sky-100">
            <span className="font-medium">Hinweis:</span> Rundmail mit Schichtplan unter{" "}
            <Link href={`${base}/freigabe`} className="font-semibold underline decoration-sky-600/60 hover:opacity-90">
              Freigabe &amp; Rundmail
            </Link>{" "}
            senden – danach wird der Status automatisch auf „{EVENT_LIFECYCLE_LABELS.SCHEDULES_SENT}“ gesetzt.
          </p>
        )}

        {canPlan && earlierStatuses.length > 0 && (
          <details key={event.lifecycleStatus} className="mt-5 text-sm">
            <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
              Status zurücksetzen
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {earlierStatuses.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={statusBusy}
                  onClick={() => revertLifecycle(s)}
                  className={`${nextBtnBase} border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700`}
                >
                  ← {EVENT_LIFECYCLE_LABELS[s]}
                </button>
              ))}
            </div>
          </details>
        )}

        {statusMsg && (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
            {statusMsg}
          </p>
        )}
      </section>

      {canPlan ? (
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Schnellzugriff</h2>
          <ul className="mt-4 space-y-2">
            <li>
              <LinkRow
                href={`${base}/schichtplan`}
                icon="calendar"
                title="Schichtplan"
                description="Disposition bearbeiten und Selbstanmeldungen prüfen"
              />
            </li>
            <li>
              <LinkRow
                href={`${base}/email-vorschlaege`}
                icon="mail"
                title="E-Mail-Vorschläge"
                description="Schichtwahl und konkurrierende Einladungen"
              />
            </li>
            <li>
              <LinkRow
                href={`${base}/freigabe`}
                icon="send"
                title="Freigabe & Rundmail"
                description="Plan sichtbar machen und E-Mails versenden"
              />
            </li>
            <li>
              <LinkRow
                href={`${base}/einstellungen`}
                icon="settings"
                title="Einstellungen"
                description="Tage und Modi, Struktur mit Bereichen, Stationen und Schichten"
              />
            </li>
          </ul>
        </div>
      ) : (
        <p className="text-slate-600 dark:text-slate-400">
          Nutze das Menü oben, z. B. <strong className="text-slate-800 dark:text-slate-200">Schichtplan</strong>, um
          die Disposition einzusehen.
        </p>
      )}

      {canDeleteEvent && (
        <div className="border-t border-slate-200 pt-5 dark:border-slate-600/80">
          <button
            type="button"
            disabled={deleteBusy}
            onClick={() => void deleteEvent()}
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-100 disabled:opacity-50 dark:border-red-700 dark:bg-red-950/70 dark:text-red-50 dark:hover:bg-red-900/80"
          >
            {deleteBusy ? "Wird gelöscht…" : "Veranstaltung löschen"}
          </button>
        </div>
      )}
    </div>
  );
}
