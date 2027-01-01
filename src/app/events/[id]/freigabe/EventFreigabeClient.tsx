"use client";

import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useEffect, useState } from "react";
import { EventLifecycleStatus } from "@prisma/client";
import { EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import type { EventPayload } from "../types";

export default function EventFreigabeClient({ event }: { event: EventPayload }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [announceSubject, setAnnounceSubject] = useState(`Schichtplan: ${event.name}`);
  const [announceBody, setAnnounceBody] = useState(
    "<p>anbei der aktuelle Schichtplan. Bitte die Hinweise in den Anhängen beachten.</p>",
  );
  const [announceDayId, setAnnounceDayId] = useState("");

  useEffect(() => {
    setOrigin(typeof window !== "undefined" ? window.location.origin : "");
  }, []);

  const publicPlanUrl =
    event.schedulePublishedAt && event.scheduleShareToken && origin
      ? `${origin}/p/schichtplan/${encodeURIComponent(event.scheduleShareToken)}`
      : "";

  const canSendPlanMail = event.lifecycleStatus === EventLifecycleStatus.PLANNING_COMPLETE;

  async function publishPlan() {
    const r = await fetch(`/api/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ schedulePublishedAt: new Date().toISOString() }),
    });
    if (!r.ok) {
      setMsg("Freigabe fehlgeschlagen.");
      return;
    }
    setMsg("Schichtplan für Helfer sichtbar freigegeben.");
    router.refresh();
  }

  async function sendAnnounce() {
    const r = await fetch(`/api/events/${event.id}/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        subject: announceSubject,
        htmlBody: announceBody,
        eventDayId: announceDayId || undefined,
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      setMsg(data.error ?? "Versand fehlgeschlagen.");
      return;
    }
    const base = `E-Mail an ${data.recipients} Empfänger (PDF: ${data.pdfAttached ? "ja" : "nein"}).`;
    setMsg(
      data.recipients > 0
        ? `${base} Status wurde auf „Pläne verschickt“ gesetzt.`
        : `${base} Keine Empfänger mit Schichtzuweisung – Status unverändert.`,
    );
    router.refresh();
  }

  async function copyPublicLink() {
    if (!publicPlanUrl) return;
    try {
      await navigator.clipboard.writeText(publicPlanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg("Link konnte nicht in die Zwischenablage kopiert werden.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Freigabe &amp; Rundmail</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Schichtplan für Helfer sichtbar machen; optional PDF des gewählten Tages an alle Helfer senden, die in diesem Event
          mindestens einer Schicht zugewiesen sind.
        </p>
      </div>

      {msg && (
        <p className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100" role="status">
          {msg}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Schichtplan freigeben</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sobald freigegeben, können Helfer den Plan in der App einsehen (sofern vorgesehen).
        </p>
        <button
          type="button"
          onClick={() => publishPlan()}
          className="mt-4 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-100 dark:hover:bg-emerald-950/60"
        >
          Schichtplan jetzt freigeben
        </button>

        {publicPlanUrl ? (
          <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-600">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Öffentlicher Link (ohne Login)</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Nur Schichtplan und Namen der Eingeteilten – ohne Kader-Liste und ohne Bearbeiten. Wer den Link hat, kann den
              Plan lesen; nicht öffentlich weitergeben, wenn das nicht gewünscht ist.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                readOnly
                value={publicPlanUrl}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                onClick={() => void copyPublicLink()}
                className="shrink-0 rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047d6]"
              >
                {copied ? "Kopiert!" : "In Zwischenablage kopieren"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Rundmail</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Versand an alle mit Schichtzuweisung. Nur bei Status „{EVENT_LIFECYCLE_LABELS.PLANNING_COMPLETE}“ möglich;
          danach wird automatisch „{EVENT_LIFECYCLE_LABELS.SCHEDULES_SENT}“ gesetzt.
        </p>
        {!canSendPlanMail && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Aktueller Status: {EVENT_LIFECYCLE_LABELS[event.lifecycleStatus]}. Bitte zuerst die Anmeldung schließen
            (Status „{EVENT_LIFECYCLE_LABELS.PLANNING_COMPLETE}“), bevor die Rundmail verschickt wird.
          </p>
        )}
        <div className="mt-4 space-y-3">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Betreff</label>
          <input
            value={announceSubject}
            onChange={(e) => setAnnounceSubject(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          />
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">HTML-Inhalt</label>
          <textarea
            value={announceBody}
            onChange={(e) => setAnnounceBody(e.target.value)}
            rows={5}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
          />
          <label className="block text-sm text-slate-700 dark:text-slate-300">
            PDF aus Tag (optional)
            <select
              value={announceDayId}
              onChange={(e) => setAnnounceDayId(e.target.value)}
              className="ml-2 rounded border border-slate-300 px-2 py-1 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">Kein PDF</option>
              {event.days.map((d) => (
                <option key={d.id} value={d.id}>
                  {format(new Date(d.date), "d.M.yyyy", { locale: de })}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!canSendPlanMail}
            onClick={() => sendAnnounce()}
            className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047d6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            E-Mails senden
          </button>
        </div>
      </section>
    </div>
  );
}
