"use client";

import { useState, type FormEvent } from "react";
import { inputClass, labelClass, mutedText } from "@/components/structure/styles";
import { extraDayRange, gapDays, type ExtraDayKind } from "@/lib/event-days";
import type { DayRow } from "../types";

const dayFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Hängt nachträglich einen Aufbautag vorne oder einen Abbautag hinten an. */
export function AddDayForm({
  eventId,
  first,
  last,
  onAdded,
}: {
  eventId: string;
  /** Erster und letzter Tag als JJJJ-MM-TT */
  first: string;
  last: string;
  onAdded: (days: DayRow[], message: string) => void;
}) {
  const [kind, setKind] = useState<ExtraDayKind>("SETUP");
  /** null = Vorschlag direkt vor bzw. nach der Veranstaltung */
  const [ownDate, setOwnDate] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { min, max, suggested } = extraDayRange(kind, first, last);
  const date = ownDate ?? suggested;
  const valid = date >= min && date <= max;
  const gap = valid ? gapDays(kind, date, first, last).length : 0;
  const label = kind === "SETUP" ? "Aufbautag" : "Abbautag";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await fetch(`/api/events/${eventId}/days`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, date }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return setError(data.error ?? "Der Tag konnte nicht hinzugefügt werden.");
      setOwnDate(null);
      onAdded(data.days, `${label} am ${dayFormat.format(new Date(date))} hinzugefügt.`);
    } catch {
      setError("Der Tag konnte nicht hinzugefügt werden.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700">
      <h3 className="font-semibold text-slate-900 dark:text-slate-100">Tag hinzufügen</h3>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <label htmlFor="new-day-kind" className={labelClass}>
            Art
          </label>
          <select
            id="new-day-kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as ExtraDayKind);
              setOwnDate(null);
              setError(null);
            }}
            className={inputClass}
          >
            <option value="SETUP">Aufbau</option>
            <option value="TEARDOWN">Abbau</option>
          </select>
        </div>
        <div className="w-44">
          <label htmlFor="new-day-date" className={labelClass}>
            Datum
          </label>
          <input
            id="new-day-date"
            type="date"
            required
            min={min}
            max={max}
            value={date}
            onChange={(e) => setOwnDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <button type="submit" disabled={pending} className="btn-secondary h-10">
          {pending ? "Wird hinzugefügt…" : `${label} hinzufügen`}
        </button>
      </div>
      <p className={`mt-3 ${mutedText}`}>
        {valid && `${dayFormat.format(new Date(date))}. `}
        {gap > 0 &&
          `${gap === 1 ? "Der Tag" : `Die ${gap} Tage`} dazwischen ${gap === 1 ? "wird" : "werden"} als „Keine Dispo“ angelegt. `}
        Möglich sind die 14 Tage {kind === "SETUP" ? "vor dem ersten" : "nach dem letzten"} Tag. Findet der{" "}
        {kind === "SETUP" ? "Aufbau" : "Abbau"} an einem vorhandenen Tag statt, ändere oben dessen Art.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
