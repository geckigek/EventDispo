"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutedText } from "@/components/structure/styles";
import type { McpSettings } from "@/lib/mcp-access";

const PERMISSIONS = [
  {
    key: "canApply",
    label: "Vorschläge in den Schichtplan übernehmen",
    hint: "Dabei geht noch keine E-Mail raus.",
  },
  {
    key: "canSend",
    label: "Anfragen per E-Mail an Helfer verschicken",
    hint: "Verschickte E-Mails lassen sich nicht zurückholen. Ob jemand im Chat wirklich zugestimmt hat, kann EventDispo nicht prüfen. Lasst deshalb im KI-Programm die Nachfrage vor dem Verschicken eingeschaltet.",
  },
] as const;

export function McpSwitch({ settings }: { settings: McpSettings }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { enabled } = settings;

  async function change(key: keyof McpSettings) {
    setBusy(true);
    const r = await fetch("/api/admin/ki", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: !settings[key] }),
    }).catch(() => null);
    setError(!r?.ok);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-slate-900 dark:text-slate-100" role="status">
          {enabled ? "Eingeschaltet" : "Ausgeschaltet"}
        </p>
        <button
          type="button"
          disabled={busy}
          className={`${enabled ? "btn-secondary" : "btn-primary"} h-10`}
          onClick={() => void change("enabled")}
        >
          {enabled ? "Ausschalten" : "Einschalten"}
        </button>
      </div>
      {enabled && (
        <fieldset className="space-y-3" disabled={busy}>
          <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Das dürfen die Programme zusätzlich
          </legend>
          {PERMISSIONS.map(({ key, label, hint }) => (
            <div key={key} className="flex items-start gap-3">
              <input
                id={`ki-${key}`}
                type="checkbox"
                className="mt-1"
                checked={settings[key]}
                aria-describedby={`ki-${key}-hinweis`}
                onChange={() => void change(key)}
              />
              <div className="min-w-0">
                <label htmlFor={`ki-${key}`} className="text-sm text-slate-900 dark:text-slate-100">
                  {label}
                </label>
                <p id={`ki-${key}-hinweis`} className={mutedText}>
                  {hint}
                </p>
              </div>
            </div>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          Speichern fehlgeschlagen. Bitte versuche es erneut.
        </p>
      )}
    </div>
  );
}
