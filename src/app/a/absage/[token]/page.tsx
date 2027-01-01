"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import type { SlotDetails } from "@/lib/slot-context";

type State = "active" | "cancelled" | "changed" | "past";
type Data = { state: State; volunteerName: string; eventName: string; slot: SlotDetails; hint: string | null };

const STATE_TEXT: Record<Exclude<State, "active">, string> = {
  cancelled: "Deine Absage ist gespeichert und der Platz wieder frei. Du musst nichts weiter tun.",
  changed: "Deine Einteilung wurde inzwischen geändert. Dieser Link gilt nicht mehr.",
  past: "Die Veranstaltung ist bereits vorbei, eine Absage ist nicht mehr möglich.",
};

export default function CancelShiftPage() {
  const token = useParams().token as string;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/public/absage/${token}`, { cache: "no-store" });
      if (r.ok) setData(await r.json());
      else setError(r.status === 404 ? "Dieser Link ist ungültig." : "Die Schicht konnte nicht geladen werden.");
    } catch {
      setError("Die Schicht konnte nicht geladen werden.");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel() {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`/api/public/absage/${token}`, { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (j.state) setData((d) => (d ? { ...d, state: j.state } : d));
      else setError(j.error ?? "Absage konnte nicht gespeichert werden.");
    } catch {
      setError("Absage konnte nicht gespeichert werden. Bitte versuche es erneut.");
    } finally {
      setSubmitting(false);
    }
  }

  const errorBox = error && (
    <p className="mt-6 bg-red-50 p-4 text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
      {error}
    </p>
  );

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        {errorBox || <p className="text-center text-slate-600">Lade Schicht…</p>}
      </div>
    );
  }

  const facts = [
    ["Veranstaltung", data.eventName],
    ["Datum", data.slot.date],
    ["Uhrzeit", data.slot.time],
    ["Bereich", data.slot.area],
    ["Schicht", data.slot.shift],
    ...(data.hint ? [["Hinweis", data.hint]] : []),
  ];

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        {data.state === "cancelled" ? "Schicht abgesagt" : "Schicht absagen"}
      </h1>
      <p className="mt-2 text-slate-600">
        Hallo <strong>{data.volunteerName}</strong>
        {data.state === "active" ? ", möchtest du diese Schicht wirklich absagen?" : ","}
      </p>
      <dl className="panel mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="break-words font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      {errorBox}
      {data.state === "active" ? (
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void cancel()}
            className="mt-6 w-full bg-red-700 py-3 font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-50"
          >
            {submitting ? "Bitte warten…" : "Ja, Schicht absagen"}
          </button>
          <p className="mt-3 text-sm text-slate-600">
            Wenn du doch dabei bist, schließe diese Seite einfach. Deine Zusage bleibt dann bestehen.
          </p>
        </>
      ) : (
        <p
          className={`mt-6 p-4 ${
            data.state === "cancelled"
              ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
              : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
          }`}
          role="status"
        >
          {STATE_TEXT[data.state]}
        </p>
      )}
      {data.state === "cancelled" && <AvailabilityForm kind="absage" token={token} />}
    </div>
  );
}
