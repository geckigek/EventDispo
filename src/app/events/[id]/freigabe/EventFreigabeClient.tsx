"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentProps } from "react";
import type { EventPayload } from "../types";
import { InfoMailForm } from "./InfoMailForm";

export default function EventFreigabeClient({
  event,
  infoMail,
}: {
  event: EventPayload;
  infoMail: Omit<ComponentProps<typeof InfoMailForm>, "event">;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(typeof window !== "undefined" ? window.location.origin : "");
  }, []);

  const publicPlanUrl =
    event.schedulePublishedAt && event.scheduleShareToken && origin
      ? `${origin}/p/schichtplan/${encodeURIComponent(event.scheduleShareToken)}`
      : "";

  async function publishPlan() {
    const r = await fetch(`/api/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ schedulePublishedAt: new Date().toISOString() }),
    });
    if (!r.ok) {
      setMsg("Freigabe fehlgeschlagen.");
      return;
    }
    setMsg("Schichtplan für Helfer sichtbar freigegeben.");
    router.refresh();
  }

  async function copyPublicLink() {
    if (!publicPlanUrl) return;
    try {
      await navigator.clipboard.writeText(publicPlanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg("Link konnte nicht in die Zwischenablage kopiert werden.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Freigabe &amp; Infomail</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Schichtplan für Helfer sichtbar machen und allen Eingeteilten ihre Schichten mit den Infos zum Fest schicken.
        </p>
      </div>

      {msg && (
        <p className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100" role="status">
          {msg}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Schichtplan freigeben</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sobald freigegeben, können Helfer den Plan in der App einsehen (sofern vorgesehen).
        </p>
        <button
          type="button"
          onClick={() => publishPlan()}
          className="mt-4 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-100 dark:hover:bg-emerald-950/60"
        >
          Schichtplan jetzt freigeben
        </button>

        {publicPlanUrl ? (
          <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-600">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Öffentlicher Link (ohne Login)</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Nur Schichtplan und Namen der Eingeteilten – ohne Kader-Liste und ohne Bearbeiten. Wer den Link hat, kann den
              Plan lesen; nicht öffentlich weitergeben, wenn das nicht gewünscht ist.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                readOnly
                value={publicPlanUrl}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                onClick={() => void copyPublicLink()}
                className="shrink-0 rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047d6]"
              >
                {copied ? "Kopiert!" : "In Zwischenablage kopieren"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <InfoMailForm event={event} {...infoMail} />
    </div>
  );
}
