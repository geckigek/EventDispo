"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiAccessList } from "@/components/AiAccessList";
import { inputClass, labelClass, mutedText } from "@/components/structure/styles";
import type { AccessRow } from "@/lib/mcp-access";

const code = "mt-1 block break-all bg-slate-100 px-3 py-2 font-mono text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100";

/** KI-Programme mit dem eigenen Konto verbinden. */
export function AiAccessPanel({ url, rows }: { url: string; rows: AccessRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [days, setDays] = useState(90);
  const [created, setCreated] = useState<{ name: string; key: string } | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCopied(null);
    const r = await fetch("/api/ai-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, days }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError(data?.error ?? "Erstellen fehlgeschlagen.");
    setCreated({ name, key: data.key });
    setName("");
    router.refresh();
  }

  async function copy() {
    // Die Zwischenablage ist nur über HTTPS oder localhost verfügbar.
    try {
      await navigator.clipboard.writeText(created!.key);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <section className="panel mt-6 max-w-2xl space-y-5" aria-labelledby="ai-heading">
      <div>
        <h2 id="ai-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          KI-Programme
        </h2>
        <p className={`mt-1 ${mutedText}`}>
          Verbinde Claude, ChatGPT oder eine lokale KI. Sie liest deine Schichtpläne und legt Vorschläge ab. Übernehmen und
          Anfragen verschicken kann sie nur, wenn ein Administrator es erlaubt.
        </p>
      </div>
      <div className="text-sm">
        <p className="font-medium text-slate-900 dark:text-slate-100">Adresse für das KI-Programm</p>
        <code className={code}>{url}</code>
        <p className={`mt-2 ${mutedText}`}>
          Fragt das Programm nach einer Anmeldung (OAuth), reicht diese Adresse. Sonst brauchst du zusätzlich einen
          Schlüssel.
        </p>
      </div>
      <form onSubmit={create} className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="ai-name" className={labelClass}>
            Neuer Schlüssel für
          </label>
          <input
            id="ai-name"
            className={inputClass}
            placeholder="z. B. Claude"
            value={name}
            maxLength={100}
            required
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="w-36">
          <label htmlFor="ai-days" className={labelClass}>
            Gültig
          </label>
          <select id="ai-days" className={inputClass} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={30}>30 Tage</option>
            <option value={90}>90 Tage</option>
            <option value={365}>1 Jahr</option>
          </select>
        </div>
        <button type="submit" disabled={busy} className="btn-primary h-10">
          Schlüssel erstellen
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {created && (
        <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
          <p className="break-words font-semibold">Schlüssel für „{created.name}“</p>
          <p>Kopiere ihn jetzt, er wird nicht noch einmal angezeigt. Behandle ihn wie ein Passwort.</p>
          <code className={code}>{created.key}</code>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary h-10" onClick={() => void copy()}>
              Kopieren
            </button>
            {copied === "yes" && "Kopiert."}
            {copied === "failed" && "Bitte von Hand markieren und kopieren."}
          </div>
        </div>
      )}
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">Verbunden</h3>
        <AiAccessList rows={rows} />
      </div>
    </section>
  );
}
