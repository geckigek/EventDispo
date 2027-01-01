"use client";

import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dangerButton, mutedText } from "@/components/structure/styles";
import type { AccessRow } from "@/lib/mcp-access";

const day = (iso: string) => format(new Date(iso), "d. MMM yyyy", { locale: de });

/** Verbundene KI-Programme mit der Möglichkeit, sie zu trennen. */
export function AiAccessList({ rows, showOwner = false }: { rows: AccessRow[]; showOwner?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(row: AccessRow) {
    if (!confirm(`„${row.name}“ trennen? Das Programm hat dann sofort keinen Zugriff mehr.`)) return;
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/ai-access/${row.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setError("Trennen fehlgeschlagen. Bitte versuche es erneut.");
    setBusy(false);
    router.refresh();
  }

  if (rows.length === 0) return <p className={mutedText}>Noch kein Programm verbunden.</p>;
  return (
    <>
      <ul className="divide-y divide-slate-200 dark:divide-slate-700">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0 text-sm">
              <p className="break-words font-medium text-slate-900 dark:text-slate-100">
                {r.name}
                {showOwner && <span className="font-normal text-slate-600 dark:text-slate-400"> von {r.owner}</span>}
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                {r.isKey ? "Schlüssel" : "Anmeldung"}, gültig bis {day(r.validUntil)},{" "}
                {r.lastUsedAt ? `zuletzt verwendet am ${day(r.lastUsedAt)}` : "noch nicht verwendet"}
              </p>
            </div>
            <button type="button" disabled={busy} className={dangerButton} onClick={() => void remove(r)}>
              Trennen
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </>
  );
}
