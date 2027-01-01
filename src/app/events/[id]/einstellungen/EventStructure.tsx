"use client";

import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { StructureEditor, type SaveResult } from "@/components/structure/StructureEditor";
import { inputClass, mutedText } from "@/components/structure/styles";
import type { StructureArea, StructureDay } from "@/lib/structure";

export function EventStructure({
  eventId,
  eventName,
  canSaveTemplate,
  onDirtyChange,
}: {
  eventId: string;
  eventName: string;
  canSaveTemplate: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<{ days: StructureDay[]; key: number } | null>(null);
  const [error, setError] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const r = await fetch(`/api/events/${eventId}/structure`, { cache: "no-store" }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok || !data) return setError(true);
    setLoaded((prev) => ({ days: data.days, key: (prev?.key ?? 0) + 1 }));
  }, [eventId]);

  useEffect(() => void load(), [load]);

  async function save(areas: StructureArea[][], changed: number[], confirmed: boolean): Promise<SaveResult> {
    if (!loaded) return { ok: false, error: "Struktur ist noch nicht geladen." };
    const r = await fetch(`/api/events/${eventId}/structure`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed,
        days: changed.map((i) => ({ id: loaded.days[i].id, version: loaded.days[i].version, areas: areas[i] })),
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        ok: false,
        error: data.error ?? "Speichern fehlgeschlagen.",
        affected: data.affected,
        reload: data.reload,
      };
    }
    // Gleicher Schlüssel: Der Editor bleibt stehen und übernimmt den neuen Stand selbst.
    setLoaded({ days: data.days, key: loaded.key });
    return {
      ok: true,
      days: (data.days as StructureDay[]).map((d) => d.areas),
      message: data.mailFailed
        ? "Gespeichert, aber nicht alle E-Mails konnten verschickt werden. Bitte gib den Betroffenen selbst Bescheid."
        : "Gespeichert.",
    };
  }

  if (error) {
    return (
      <p className="text-sm text-red-700 dark:text-red-400">
        Struktur konnte nicht geladen werden.{" "}
        <button type="button" className="underline" onClick={() => void load()}>
          Erneut versuchen
        </button>
      </p>
    );
  }
  if (!loaded) return <p className={mutedText}>Lade Struktur…</p>;

  return (
    <>
      <StructureEditor
        key={loaded.key}
        days={loaded.days.map((d) => ({
          title: format(new Date(d.date), "EEEEEE d.M.", { locale: de }),
          kind: d.kind,
          areas: d.areas,
        }))}
        onSave={save}
        onReload={() => void load()}
        onDirtyChange={onDirtyChange}
        actions={(dirty) =>
          canSaveTemplate && (
            <button
              type="button"
              className="btn-secondary h-10"
              disabled={dirty}
              title={dirty ? "Bitte zuerst speichern" : undefined}
              onClick={() => setTemplateOpen(true)}
            >
              Als Vorlage speichern
            </button>
          )
        }
      />
      {templateOpen && (
        <SaveTemplateDialog eventId={eventId} eventName={eventName} onClose={() => setTemplateOpen(false)} />
      )}
    </>
  );
}

function SaveTemplateDialog({
  eventId,
  eventName,
  onClose,
}: {
  eventId: string;
  eventName: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(eventName.replace(/\s*\b\d{4}$/, "") || eventName);
  const [state, setState] = useState<"edit" | "exists" | "pending" | "done">("edit");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const replace = state === "exists";
    setState("pending");
    setError(null);
    const r = await fetch("/api/event-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, eventId, replace }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) return setState("done");
    setState(data?.exists ? "exists" : "edit");
    setError(data?.error ?? "Speichern fehlgeschlagen.");
  }

  return (
    <Modal title="Als Vorlage speichern" onClose={onClose}>
      {state === "done" ? (
        <>
          <p>Die Vorlage „{name.trim()}“ ist gespeichert. Du findest sie unter Veranstaltungen, Vorlagen.</p>
          <div className="flex justify-end">
            <button type="button" className="btn-primary h-10" onClick={onClose}>
              Fertig
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            Name der Vorlage
            <input
              required
              maxLength={200}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setState("edit");
                setError(null);
              }}
              className={`${inputClass} mt-1`}
            />
          </label>
          <p className={mutedText}>
            Gespeichert werden Tage, Bereiche, Stationen, Zeiten und Plätze, aber keine Helfer.
          </p>
          {error && (
            <p role="alert" className="text-red-700 dark:text-red-400">
              {error} {state === "exists" && "Möchtest du sie durch diesen Stand ersetzen?"}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary h-10" onClick={onClose}>
              Abbrechen
            </button>
            <button type="submit" className="btn-primary h-10" disabled={state === "pending" || !name.trim()}>
              {state === "exists" ? "Vorlage ersetzen" : "Speichern"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
