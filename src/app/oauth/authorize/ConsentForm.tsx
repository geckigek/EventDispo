"use client";

import { useState } from "react";
import type { McpSettings } from "@/lib/mcp-access";

export function ConsentForm({
  request,
  settings,
  clientName,
  target,
  account,
}: {
  request: Record<string, string>;
  settings: McpSettings;
  clientName: string;
  target: string;
  account: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(allow: boolean) {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/oauth/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allow, request }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok && data?.redirect) {
      window.location.assign(data.redirect);
      return;
    }
    setBusy(false);
    setError(data?.error ?? "Server nicht erreichbar. Bitte versuche es erneut.");
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-900">
        „{clientName}“ mit EventDispo verbinden?
      </h1>
      <div className="mt-4 space-y-4 text-slate-700">
        <p>Das Programm darf dann mit deinem Konto:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>deine Veranstaltungen und Schichtpläne lesen, mit den Namen der Helfer</li>
          <li>sehen, wer für eine Schicht infrage kommt, samt Wünschen, Tags und Erfahrung</li>
          <li>Vorschläge ablegen{!settings.canApply && ", die du selbst prüfst und übernimmst"}</li>
          {settings.canApply && <li>Vorschläge in den Schichtplan übernehmen</li>}
          {settings.canSend && <li>Anfragen per E-Mail an eingeteilte Helfer verschicken</li>}
        </ul>
        <p>
          Es bekommt keine E-Mail-Adressen und Telefonnummern{!settings.canSend && " und kann keine E-Mails verschicken"}.
          Alles, was es liest, geht an den Anbieter der KI. Was Programme dürfen, legt ein Administrator fest und kann es
          später ändern.
        </p>
        <dl className="border-y border-slate-200 py-3 text-sm dark:border-slate-700">
          <dt className="text-slate-600">Dein Konto</dt>
          <dd className="break-all font-medium text-slate-900">{account}</dd>
          <dt className="mt-2 text-slate-600">Die Anmeldung geht an</dt>
          <dd className="break-all font-medium text-slate-900">{target}</dd>
        </dl>
        <p className="text-sm">Stimme nur zu, wenn du die Verbindung gerade selbst gestartet hast.</p>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" disabled={busy} className="btn-primary h-11" onClick={() => void answer(true)}>
          Verbinden
        </button>
        <button type="button" disabled={busy} className="btn-secondary h-11" onClick={() => void answer(false)}>
          Ablehnen
        </button>
      </div>
    </div>
  );
}
