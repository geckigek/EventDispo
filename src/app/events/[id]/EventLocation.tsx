"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { inputClass, mutedText } from "@/components/structure/styles";
import { LOCATION_MAX_LENGTH } from "@/lib/event-location";

const linkCls = "font-medium text-slate-900 underline dark:text-slate-100";

/** Ort der Veranstaltung, direkt auf der Übersicht änderbar */
export function EventLocation({ eventId, location }: { eventId: string; location: string | null }) {
  const router = useRouter();
  /** null = nicht in Bearbeitung */
  const [draft, setDraft] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const r = await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location: draft }),
    }).catch(() => null);
    setPending(false);
    if (!r?.ok) return setError("Der Ort konnte nicht gespeichert werden.");
    setDraft(null);
    router.refresh();
  }

  if (draft === null) {
    return (
      <p className="break-words text-sm text-slate-700 dark:text-slate-300">
        {location && <>Ort: {location} · </>}
        <button type="button" className={linkCls} onClick={() => setDraft(location ?? "")}>
          {location ? "Ort ändern" : "Ort hinzufügen"}
        </button>
      </p>
    );
  }
  return (
    <form onSubmit={save} className="max-w-xl">
      <label htmlFor="event-location" className="text-sm font-medium text-slate-700 dark:text-slate-300">
        Ort
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id="event-location"
          autoFocus
          value={draft}
          maxLength={LOCATION_MAX_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="z. B. Gemeindehalle, Hauptstraße 1, 12345 Musterstadt"
          className={`${inputClass} min-w-0 flex-1 basis-64`}
        />
        <button type="submit" disabled={pending} className="btn-primary h-11">
          Speichern
        </button>
        <button type="button" disabled={pending} className="btn-secondary h-11" onClick={() => setDraft(null)}>
          Abbrechen
        </button>
      </div>
      <p className={`mt-1 ${mutedText}`}>
        Steht in der Infomail und in den Kalenderdateien. Schon verschickte Kalenderdateien ändern sich nicht.
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
