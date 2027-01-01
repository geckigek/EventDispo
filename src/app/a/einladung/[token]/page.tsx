"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, use } from "react";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import type { SlotDetails } from "@/lib/slot-context";

export default function CompetingInvitePage(props: { searchParams: Promise<{ antwort?: string }> }) {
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
    slot: SlotDetails;
    competing: boolean;
    status: string;
    expired: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<"accept" | "decline" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch(`/api/public/invite/${token}`);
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

  async function answer(decision: "accept" | "decline") {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`/api/public/invite/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const j = await r.json();
      if (!r.ok) {
        await load();
        setError(j.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setDone(decision);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-slate-600">Lade Einladung…</div>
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

  const alreadyHandled = data.status !== "PENDING" || done !== null;
  const accepted = done === "accept" || data.status === "ACCEPTED";
  const declined = done === "decline" || data.status === "DECLINED";

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{prefersDecline ? "Schicht absagen" : "Kannst du uns helfen?"}</h1>
      <p className="mt-2 text-slate-600">
        Hallo <strong>{data.volunteerName}</strong>,
      </p>
      <p className="mt-2 text-slate-700">
        unser Event <strong>{data.eventName}</strong> steht wieder an. Es geht um diese Schicht:
      </p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-800">
        {[
          ["Datum", data.slot.date],
          ["Uhrzeit", data.slot.time],
          ["Bereich", data.slot.area],
          ["Schicht", data.slot.shift],
        ].map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-600">{label}</dt>
            <dd className="font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      {data.competing && !alreadyHandled && !data.expired && (
        <p className="mt-3 text-sm text-slate-600">
          Wir haben mehrere Personen gefragt. Die <strong>erste Zusage</strong> erhält den Platz.
        </p>
      )}

      {data.expired && !alreadyHandled && (
        <p className="mt-4 rounded-lg bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">Dieser Link ist abgelaufen.</p>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-4 text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
          {error}
        </p>
      )}

      {alreadyHandled && (
        <p className="mt-6 rounded-lg bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {accepted
            ? "Danke, du bist eingeteilt! Deine Zusage ist gespeichert."
            : declined
              ? "Schade, dass es diesmal nicht klappt. Danke, dass du Bescheid gegeben hast!"
              : "Diese Einladung ist nicht mehr aktiv."}
        </p>
      )}
      {declined && <AvailabilityForm kind="einladung" token={token} />}

      {!alreadyHandled && !data.expired && (
        <div className={`mt-8 flex gap-3 ${prefersDecline ? "flex-col-reverse" : "flex-col"}`}>
          <button
            type="button"
            disabled={submitting}
            onClick={() => answer("accept")}
            className={`${prefersDecline ? "btn-secondary" : "btn-primary"} h-12 w-full text-base`}
          >
            {prefersDecline ? "Doch zusagen" : "Ja, ich helfe"}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => answer("decline")}
            className={`${prefersDecline ? "btn-primary" : "btn-secondary"} h-12 w-full text-base`}
          >
            {prefersDecline ? "Absage bestätigen" : "Leider nein"}
          </button>
        </div>
      )}
    </div>
  );
}
