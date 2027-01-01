"use client";

import { EventLifecycleStatus } from "@prisma/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useEffect, useState } from "react";
import { EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import type { EventPayload, RosterVol } from "../types";

export default function EventEmailProposalsClient({
  event,
  rosterVolunteers,
}: {
  event: EventPayload;
  rosterVolunteers: RosterVol[];
}) {
  const [layoutDayId, setLayoutDayId] = useState(event.days[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [slotOptions, setSlotOptions] = useState<{ id: string; summary: string; free: boolean }[]>([]);
  const [offerVolunteerId, setOfferVolunteerId] = useState("");
  const [offerSlotIds, setOfferSlotIds] = useState<string[]>([]);
  const [compSlotId, setCompSlotId] = useState("");
  const [compVolIds, setCompVolIds] = useState<string[]>([]);

  useEffect(() => {
    if (!layoutDayId) return;
    let cancelled = false;
    (async () => {
      const r = await fetch(`/api/events/${event.id}/slot-options?eventDayId=${layoutDayId}`, {
        credentials: "include",
      });
      if (!r.ok || cancelled) return;
      const j = await r.json();
      if (!cancelled) setSlotOptions(j.slots ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [event.id, layoutDayId]);

  async function sendOfferChoice() {
    if (!offerVolunteerId || offerSlotIds.length < 2) {
      setMsg("Schichtwahl: eine Person und mindestens zwei Schichtplätze wählen.");
      return;
    }
    const r = await fetch(`/api/events/${event.id}/proposals/offer-choice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ volunteerId: offerVolunteerId, shiftSlotIds: offerSlotIds }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      setMsg(data.error ?? "Versand fehlgeschlagen.");
      return;
    }
    setMsg("Schichtwahl-E-Mail wurde versendet (siehe SMTP / Konsole).");
  }

  async function sendCompeting() {
    if (!compSlotId || compVolIds.length < 2) {
      setMsg("Konkurrierend: einen Platz und mindestens zwei Personen wählen.");
      return;
    }
    const r = await fetch(`/api/events/${event.id}/proposals/competing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ shiftSlotId: compSlotId, volunteerIds: compVolIds }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      setMsg(data.error ?? "Versand fehlgeschlagen.");
      return;
    }
    setMsg(`Konkurrierende Einladungen versendet (${data.sent ?? 0} Mails).`);
  }

  const inputCls =
    "mt-1 block w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100";
  const labelCls = "block text-sm font-medium text-slate-800 dark:text-slate-200";

  const proposalsActive = event.lifecycleStatus === EventLifecycleStatus.REGISTRATION_OPEN;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">E-Mail-Vorschläge</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Schichtwahl: mehrere freie Plätze → Person wählt per Link eine. Konkurrierend: ein freier Platz → mehrere Personen,
          erste bestätigte Zusage gewinnt.
        </p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Öffentliche Seiten:{" "}
          <code className="rounded bg-slate-100 px-1 dark:bg-slate-800 dark:text-slate-200">/a/vorschlag/[Token]</code>,{" "}
          <code className="rounded bg-slate-100 px-1 dark:bg-slate-800 dark:text-slate-200">/a/einladung/[Token]</code> ·
          Basis-URL aus <code className="rounded bg-slate-100 px-1 dark:bg-slate-800 dark:text-slate-200">APP_URL</code>.
        </p>
      </div>

      {msg && (
        <p
          className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100"
          role="status"
        >
          {msg}
        </p>
      )}

      {!proposalsActive && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          Anmelde-E-Mails sind nur bei Status „{EVENT_LIFECYCLE_LABELS.REGISTRATION_OPEN}“ möglich. Aktuell:{" "}
          <strong>{EVENT_LIFECYCLE_LABELS[event.lifecycleStatus]}</strong>.
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <label className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Tag für Schichtplatz-Liste
          <select
            value={layoutDayId}
            onChange={(e) => setLayoutDayId(e.target.value)}
            className="ml-2 rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100"
          >
            {event.days.map((d) => (
              <option key={d.id} value={d.id}>
                {format(new Date(d.date), "d.M.yyyy", { locale: de })}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-8 space-y-4 border-t border-slate-100 pt-6">
          <h2 className="text-sm font-semibold text-slate-800">Schichtwahl (eine von mehreren)</h2>
          <label className="block text-sm">
            Person
            <select
              value={offerVolunteerId}
              onChange={(e) => setOfferVolunteerId(e.target.value)}
              className="mt-1 block w-full max-w-md rounded border border-slate-300 px-2 py-2 text-sm"
            >
              <option value="">— wählen —</option>
              {rosterVolunteers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.fullName} ({v.email})
                </option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Schichtplätze (Strg/Cmd für Mehrfachauswahl, mind. 2)
            <select
              multiple
              size={8}
              value={offerSlotIds}
              onChange={(e) => setOfferSlotIds(Array.from(e.target.selectedOptions, (o) => o.value))}
              className="mt-1 block w-full max-w-2xl rounded border border-slate-300 bg-white px-2 py-2 font-mono text-xs text-slate-900 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100"
            >
              {slotOptions.map((s) => (
                <option key={s.id} value={s.id} disabled={!s.free}>
                  {s.summary} {!s.free ? "(belegt)" : ""}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!proposalsActive}
            onClick={() => sendOfferChoice()}
            className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0047d6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Schichtwahl per E-Mail senden
          </button>
        </div>

        <div className="mt-8 space-y-4 border-t border-slate-100 pt-6 dark:border-slate-600">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Konkurrierende Zusage (ein Platz)</h2>
          <label className={labelCls}>
            Schichtplatz (genau einer, frei)
            <select
              value={compSlotId}
              onChange={(e) => setCompSlotId(e.target.value)}
              className={`${inputCls} max-w-2xl`}
            >
              <option value="">— wählen —</option>
              {slotOptions.map((s) => (
                <option key={s.id} value={s.id} disabled={!s.free}>
                  {s.summary} {!s.free ? "(belegt)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Personen (Strg/Cmd, mind. 2)
            <select
              multiple
              size={8}
              value={compVolIds}
              onChange={(e) => setCompVolIds(Array.from(e.target.selectedOptions, (o) => o.value))}
              className={`${inputCls} max-w-md`}
            >
              {rosterVolunteers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.fullName}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!proposalsActive}
            onClick={() => sendCompeting()}
            className="rounded-lg border border-brand-blue bg-white px-4 py-2 text-sm font-semibold text-brand-blue hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-400 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
          >
            Einladungen senden
          </button>
        </div>
      </section>
    </div>
  );
}
