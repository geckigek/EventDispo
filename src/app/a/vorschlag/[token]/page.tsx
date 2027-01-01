"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, use } from "react";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import type { SlotDetails } from "@/lib/slot-context";

type Option = { shiftSlotId: string; slot: SlotDetails; stillAvailable: boolean };

export default function OfferChoicePage(props: { searchParams: Promise<{ antwort?: string }> }) {
  const searchParams = use(props.searchParams);
  /** Aus der E-Mail über „Leider nein“ gekommen: Absage als Hauptaktion anbieten. */
  const prefersDecline = searchParams.antwort === "nein";
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    eventName: string;
    volunteerName: string;
    status: string;
    expired: boolean;
    resolved: boolean;
    options: Option[];
  } | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch(`/api/public/offer/${token}`);
    if (!r.ok) {
      setError("Dieser Link ist ungültig.");
      setData(null);
      setLoading(false);
      return;
    }
    const j = await r.json();
    setData(j);
    setError(null);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(answer: { shiftSlotId: string } | { decision: "decline" }) {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`/api/public/offer/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answer),
      });
      const j = await r.json();
      if (!r.ok) {
        await load();
        setError(j.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      router.refresh();
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-slate-600">Lade Schichtwahl…</div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <p className="rounded-lg bg-red-50 p-4 text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{prefersDecline ? "Schichten absagen" : "Kannst du uns helfen?"}</h1>
      <p className="mt-2 text-slate-600">
        Hallo <strong>{data.volunteerName}</strong>, unser Event <strong>{data.eventName}</strong> steht wieder an. Bei welcher
        Schicht könntest du helfen?
      </p>

      {data.resolved && (
        <p className="mt-4 rounded-lg bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {data.status === "CANCELLED"
            ? "Schade, dass es diesmal nicht klappt. Danke, dass du Bescheid gegeben hast!"
            : "Danke, deine Schichtwahl ist gespeichert!"}
        </p>
      )}
      {data.status === "CANCELLED" && <AvailabilityForm kind="vorschlag" token={token} />}

      {data.expired && !data.resolved && (
        <p className="mt-4 rounded-lg bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">Dieser Link ist abgelaufen.</p>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-4 text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
          {error}
        </p>
      )}

      {!data.resolved && !data.expired && (
        <ul className="mt-6 space-y-3">
          {data.options.map((o) => (
            <li key={o.shiftSlotId}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                  o.stillAvailable ? "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" : "border-slate-100 bg-slate-50 opacity-60 dark:border-slate-700 dark:bg-slate-800"
                }`}
              >
                <input
                  type="radio"
                  name="slot"
                  disabled={!o.stillAvailable}
                  checked={pick === o.shiftSlotId}
                  onChange={() => setPick(o.shiftSlotId)}
                  className="mt-1"
                />
                <span className="text-sm text-slate-600">
                  <strong className="block font-medium text-slate-900">
                    {o.slot.date}, {o.slot.time}
                  </strong>
                  {o.slot.area} · {o.slot.shift}
                </span>
                {!o.stillAvailable && (
                  <span className="ml-auto text-xs text-red-600">belegt</span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}

      {!data.resolved && !data.expired && (
        <div className={`mt-8 flex gap-3 ${prefersDecline ? "flex-col-reverse" : "flex-col"}`}>
          <button
            type="button"
            disabled={!pick || submitting}
            onClick={() => pick && submit({ shiftSlotId: pick })}
            className={`${prefersDecline ? "btn-secondary" : "btn-primary"} h-12 w-full text-base`}
          >
            Auswahl bestätigen
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submit({ decision: "decline" })}
            className={`${prefersDecline ? "btn-primary" : "btn-secondary"} h-12 w-full text-base`}
          >
            {prefersDecline ? "Absage bestätigen" : "Leider passt keine davon"}
          </button>
        </div>
      )}
    </div>
  );
}
