"use client";

import { useEffect, useState } from "react";
import { inputClass, labelClass } from "@/components/structure/styles";
import type { AvailabilityKind } from "@/lib/availability-link";

type Day = { id: string; label: string; window: { fromTime: string | null; toTime: string | null } | null };
type Choice = { on: boolean; from: string; to: string };

/** Freiwillige Frage nach der Absage: Wann könntest du bei dieser Veranstaltung stattdessen helfen? */
export function AvailabilityForm({ kind, token }: { kind: AvailabilityKind; token: string }) {
  const url = `/api/public/verfuegbarkeit/${kind}/${token}`;
  const [days, setDays] = useState<Day[]>([]);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"times" | "none" | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await fetch(url, { cache: "no-store" }).catch(() => null);
      if (!r?.ok || cancelled) return;
      const data: { days: Day[]; note: string } = await r.json();
      if (cancelled) return;
      setDays(data.days);
      setNote(data.note);
      setChoices(
        Object.fromEntries(
          data.days.map((d) => [
            d.id,
            { on: !!d.window, from: d.window?.fromTime ?? "", to: d.window?.toTime ?? "" },
          ]),
        ),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Ohne kommende Tage gibt es nichts zu fragen.
  if (days.length === 0) return null;

  const change = (id: string, part: Partial<Choice>) => {
    setSaved(null);
    setChoices((c) => ({ ...c, [id]: { ...c[id], ...part } }));
  };
  const picked = days.filter((d) => choices[d.id].on);
  const hadTimes = days.some((d) => d.window);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const body = {
        days: picked.map((d) => ({ id: d.id, fromTime: choices[d.id].from || null, toTime: choices[d.id].to || null })),
        note,
      };
      const r = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setDays((prev) =>
        prev.map((d) => {
          const entry = body.days.find((b) => b.id === d.id);
          return { ...d, window: entry ? { fromTime: entry.fromTime, toTime: entry.toTime } : null };
        }),
      );
      setSaved(picked.length > 0 ? "times" : "none");
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="panel mt-6" aria-labelledby="availability-heading">
      <h2 id="availability-heading" className="text-lg font-semibold text-slate-900">
        Könntest du zu einer anderen Zeit helfen?
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Freiwillig: Wähle die Tage, an denen du helfen könntest. Lässt du die Uhrzeit leer, gilt der ganze Tag. Die
        Planung kann dich dann noch einmal anfragen.
      </p>
      <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-700">
        {days.map((d) => {
          const c = choices[d.id];
          return (
            <li key={d.id} className="py-3">
              <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-900">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={c.on}
                  onChange={(e) => change(d.id, { on: e.target.checked })}
                />
                {d.label}
              </label>
              {c.on && (
                <div className="mt-3 grid grid-cols-2 gap-3 pl-8">
                  {(["from", "to"] as const).map((side) => (
                    <div key={side}>
                      <label htmlFor={`${side}-${d.id}`} className={labelClass}>
                        {side === "from" ? "Von (optional)" : "Bis (optional)"}
                      </label>
                      <input
                        id={`${side}-${d.id}`}
                        type="time"
                        className={inputClass}
                        value={c[side]}
                        onChange={(e) => change(d.id, { [side]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {picked.length > 0 && (
        <div className="mt-2">
          <label htmlFor="availability-note" className={labelClass}>
            Bemerkung (optional)
          </label>
          <input
            id="availability-note"
            className={inputClass}
            maxLength={300}
            value={note}
            onChange={(e) => {
              setSaved(null);
              setNote(e.target.value);
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="mt-4 text-sm text-emerald-800 dark:text-emerald-200">
          {saved === "times" ? "Danke! Die Planung weiß jetzt, wann du Zeit hättest." : "Deine Zeiten wurden entfernt."}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || (picked.length === 0 && !hadTimes)}
        className="btn-primary mt-4 h-12 w-full text-base"
      >
        {busy ? "Bitte warten…" : "Zeiten mitteilen"}
      </button>
    </form>
  );
}
