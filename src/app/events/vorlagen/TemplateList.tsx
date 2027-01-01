"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { dangerButton, mutedText } from "@/components/structure/styles";
import type { EventTemplateData } from "@/lib/event-templates";
import { daysLabel, structureSummary } from "@/lib/structure";
import { WEEKDAYS } from "@/lib/weekdays";

export function TemplateList({ templates }: { templates: EventTemplateData[] }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<EventTemplateData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(t: EventTemplateData) {
    setDeleting(null);
    const r = await fetch(`/api/event-templates/${t.id}`, { method: "DELETE" }).catch(() => null);
    setError(r?.ok ? null : "Die Vorlage konnte nicht gelöscht werden.");
    router.refresh();
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Vorlagen</h1>
      <p className={`mt-1 max-w-2xl ${mutedText}`}>
        Eine Vorlage merkt sich Tage, Bereiche, Stationen, Zeiten und Plätze. Neue Vorlagen entstehen aus einer
        Veranstaltung: Einstellungen, Struktur, „Als Vorlage speichern“.
      </p>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {templates.length === 0 ? (
        <p className={`panel mt-6 ${mutedText}`}>Noch keine Vorlagen.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {templates.map((t) => (
            <li key={t.id} className="panel flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="break-words text-lg font-semibold text-slate-900 dark:text-slate-100">{t.name}</h2>
                <p className={mutedText}>
                  {daysLabel(t.days.length)} ab {WEEKDAYS[t.startWeekday]}, {structureSummary(t.days.flatMap((d) => d.areas))}
                  {t.lastUsedFor && `, zuletzt für ${t.lastUsedFor}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={dangerButton} onClick={() => setDeleting(t)}>
                  Löschen
                </button>
                <Link href={`/events/vorlagen/${t.id}`} className="btn-secondary h-10">
                  Bearbeiten
                </Link>
                <Link href={`/events/new?vorlage=${t.id}`} className="btn-primary h-10">
                  Veranstaltung anlegen
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <Modal title="Vorlage löschen?" onClose={() => setDeleting(null)}>
          <p>„{deleting.name}“ wird entfernt. Veranstaltungen, die daraus entstanden sind, bleiben bestehen.</p>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary h-10" onClick={() => setDeleting(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="h-10 bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
              onClick={() => void remove(deleting)}
            >
              Löschen
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
