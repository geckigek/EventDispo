"use client";

import type { ReplacementMode } from "@prisma/client";
import { useState } from "react";
import { mutedText, warnBox } from "@/components/structure/styles";

const MODES: { value: ReplacementMode; label: string; text: string }[] = [
  { value: "OFF", label: "Aus", text: "Der Platz wird frei und du suchst selbst Ersatz." },
  {
    value: "SUGGEST",
    label: "Ersatz vormerken",
    text: "Die nächste passende Person wird eingetragen, aber nicht angefragt. Du prüfst sie im Schichtplan und verschickst die Anfrage.",
  },
  {
    value: "ASK",
    label: "Ersatz automatisch anfragen",
    text: "Die nächste passende Person wird eingetragen und sofort per E-Mail angefragt, ohne dass du zustimmst. Sagt auch sie ab, ist die nächste dran.",
  },
];

export function ReplacementSettings({
  eventId,
  saved,
  onSaved,
  smtpReady,
  canWrite,
}: {
  eventId: string;
  saved: ReplacementMode;
  onSaved: (mode: ReplacementMode) => void;
  smtpReady: boolean;
  canWrite: boolean;
}) {
  const [mode, setMode] = useState(saved);
  const [state, setState] = useState<"edit" | "pending" | "done" | "error">("edit");

  async function save() {
    setState("pending");
    const r = await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replacementMode: mode }),
    }).catch(() => null);
    if (r?.ok) onSaved(mode);
    setState(r?.ok ? "done" : "error");
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Nachrücken nach einer Absage</h2>
      <p className={`mt-1 ${mutedText}`}>
        Was soll passieren, wenn jemand eine Schicht absagt? Ausgewählt wird nach denselben Regeln wie bei „Plan
        vorschlagen“. Über jede Absage und den Ersatz bekommt die Person, die die Veranstaltung angelegt hat, eine
        E-Mail.
      </p>
      <fieldset disabled={!canWrite || state === "pending"} className="mt-4 space-y-4">
        <legend className="sr-only">Nachrücken nach einer Absage</legend>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-start gap-3">
            <input
              type="radio"
              name="replacement-mode"
              className="mt-1"
              checked={mode === m.value}
              onChange={() => {
                setMode(m.value);
                setState("edit");
              }}
            />
            <span>
              <span className="block font-medium text-slate-900 dark:text-slate-100">{m.label}</span>
              <span className={mutedText}>{m.text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {mode === "ASK" && !smtpReady && (
        <p className={`mt-4 ${warnBox}`}>
          Der E-Mail-Versand ist noch nicht eingerichtet. Bis dahin wird Ersatz nur vorgemerkt.
        </p>
      )}
      {canWrite && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary h-10"
            disabled={mode === saved || state === "pending"}
            onClick={() => void save()}
          >
            Speichern
          </button>
          {state === "done" && (
            <p role="status" className={mutedText}>
              Gespeichert.
            </p>
          )}
          {state === "error" && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              Speichern fehlgeschlagen.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
