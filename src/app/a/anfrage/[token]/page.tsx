"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, use } from "react";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import type { SlotDetails } from "@/lib/slot-context";

type Decision = "accept" | "decline";
type RequestedShift = { id: string; status: string; slot: SlotDetails };
type RequestData = { eventName: string; volunteerName: string; expired: boolean; shifts: RequestedShift[] };

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  ACCEPTED: { text: "Zugesagt", className: "text-emerald-700 dark:text-emerald-300" },
  DECLINED: { text: "Abgesagt", className: "text-red-700 dark:text-red-300" },
  SUPERSEDED: { text: "Nicht mehr verfügbar", className: "text-slate-600 dark:text-slate-400" },
};

export default function ShiftRequestPage(props: { searchParams: Promise<{ antwort?: string }> }) {
  const searchParams = use(props.searchParams);
  const token = useParams().token as string;
  const [data, setData] = useState<RequestData | null>(null);
  const [choices, setChoices] = useState<Record<string, Decision>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (): Promise<RequestData | null> => {
    const r = await fetch(`/api/public/anfrage/${token}`);
    if (!r.ok) {
      setError("Dieser Link ist ungültig.");
      return null;
    }
    const j: RequestData = await r.json();
    setData(j);
    return j;
  }, [token]);

  const chooseAll = (shifts: RequestedShift[], decision: Decision) =>
    setChoices(Object.fromEntries(shifts.filter((s) => s.status === "PENDING").map((s) => [s.id, decision])));

  useEffect(() => {
    void load().then((j) => {
      // Aus der E-Mail über „Leider nein“ gekommen: Absage vorauswählen, abgeschickt wird erst per Klick.
      if (j && searchParams.antwort === "nein") chooseAll(j.shifts, "decline");
    });
  }, [load, searchParams.antwort]);

  async function submit(answers: Record<string, Decision>) {
    setSubmitting(true);
    setError(null);
    try {
      const r = await fetch(`/api/public/anfrage/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: Object.entries(answers).map(([id, decision]) => ({ id, decision })) }),
      });
      const j = await r.json().catch(() => ({}));
      await load();
      setChoices({});
      if (!r.ok) setError(j.error ?? "Speichern fehlgeschlagen.");
      else if (j.failed > 0) setError("Nicht alle Antworten konnten gespeichert werden. Bitte prüfe die Liste.");
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!data) {
    return <p className="mx-auto max-w-xl py-10 text-center text-slate-600">{error ?? "Lade Anfrage…"}</p>;
  }

  const open = data.shifts.filter((s) => s.status === "PENDING");
  const accepted = data.shifts.some((s) => s.status === "ACCEPTED");
  const canAnswer = open.length > 0 && !data.expired;
  const single = data.shifts.length === 1;
  const allChosen = open.every((s) => choices[s.id]);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Kannst du uns helfen?</h1>
      <p className="mt-3 text-slate-700">
        Hallo <strong>{data.volunteerName}</strong>, unser Event <strong>{data.eventName}</strong> steht wieder an.{" "}
        {single ? "Es geht um diese Schicht:" : "Es geht um diese Schichten:"}
      </p>

      {error && (
        <p className="mt-4 bg-red-50 p-4 text-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
          {error}
        </p>
      )}

      {canAnswer && !single && open.length > 1 && (
        <div className="mt-6 flex gap-3">
          <button type="button" className="btn-secondary" onClick={() => chooseAll(open, "accept")}>
            Alle zusagen
          </button>
          <button type="button" className="btn-secondary" onClick={() => chooseAll(open, "decline")}>
            Alle absagen
          </button>
        </div>
      )}

      <ul className="mt-4 border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        {data.shifts.map((s) => {
          const label = STATUS_LABEL[s.status];
          return (
            <li
              key={s.id}
              className="flex flex-col gap-3 border-b border-slate-200 p-4 last:border-b-0 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="text-sm text-slate-600">
                <strong className="block font-medium text-slate-900">
                  {s.slot.date}, {s.slot.time}
                </strong>
                {s.slot.area} · {s.slot.shift}
              </div>
              {label ? (
                <span className={`shrink-0 text-sm font-semibold ${label.className}`}>{label.text}</span>
              ) : (
                canAnswer &&
                !single && (
                  <fieldset className="flex shrink-0 gap-4 text-sm font-medium text-slate-900" disabled={submitting}>
                    <legend className="sr-only">
                      Antwort für {s.slot.date}, {s.slot.time}
                    </legend>
                    {(["accept", "decline"] as const).map((d) => (
                      <label key={d} className="flex cursor-pointer items-center gap-2 py-1">
                        <input
                          type="radio"
                          name={s.id}
                          checked={choices[s.id] === d}
                          onChange={() => setChoices((c) => ({ ...c, [s.id]: d }))}
                          className="h-4 w-4"
                        />
                        {d === "accept" ? "Zusagen" : "Absagen"}
                      </label>
                    ))}
                  </fieldset>
                )
              )}
            </li>
          );
        })}
      </ul>

      {canAnswer && single && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => submit({ [open[0].id]: "accept" })}
            className="btn-primary h-12 text-base"
          >
            Ja, ich helfe
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submit({ [open[0].id]: "decline" })}
            className="btn-secondary h-12 text-base"
          >
            Leider nein
          </button>
        </div>
      )}
      {canAnswer && !single && (
        <button
          type="button"
          disabled={submitting || !allChosen}
          onClick={() => submit(choices)}
          className="btn-primary mt-6 h-12 w-full text-base"
        >
          {submitting ? "Bitte warten…" : allChosen ? "Antwort senden" : "Bitte jede Schicht beantworten"}
        </button>
      )}

      {open.length > 0 && data.expired && (
        <p className="mt-4 bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          Dieser Link ist abgelaufen. Bitte melde dich direkt bei der Planung.
        </p>
      )}
      {open.length === 0 && (
        <p className="mt-6 bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {accepted
            ? "Danke für deine Hilfe! Deine Antwort ist gespeichert."
            : "Danke, dass du Bescheid gegeben hast! Deine Antwort ist gespeichert."}
        </p>
      )}
      {open.length === 0 && data.shifts.some((s) => s.status === "DECLINED") && (
        <AvailabilityForm kind="anfrage" token={token} />
      )}
    </div>
  );
}
