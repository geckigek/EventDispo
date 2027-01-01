"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function McpSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggle() {
    setBusy(true);
    const r = await fetch("/api/admin/ki", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !enabled }),
    }).catch(() => null);
    setError(!r?.ok);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="font-semibold text-slate-900 dark:text-slate-100" role="status">
        {enabled ? "Eingeschaltet" : "Ausgeschaltet"}
      </p>
      <button
        type="button"
        disabled={busy}
        className={`${enabled ? "btn-secondary" : "btn-primary"} h-10`}
        onClick={() => void toggle()}
      >
        {enabled ? "Ausschalten" : "Einschalten"}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-400">
          Speichern fehlgeschlagen. Bitte versuche es erneut.
        </p>
      )}
    </div>
  );
}
