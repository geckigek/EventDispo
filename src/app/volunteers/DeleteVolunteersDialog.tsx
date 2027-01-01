"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { mutedText } from "@/components/structure/styles";

/** Fragt vor dem Löschen nach und warnt, wenn jemand noch für kommende Schichten eingeteilt ist. */
export function DeleteVolunteersDialog({
  volunteers,
  onClose,
  onDeleted,
}: {
  volunteers: { id: string; fullName: string }[];
  onClose: () => void;
  onDeleted: (message: string) => void;
}) {
  const [affected, setAffected] = useState<{ name: string; shifts: number }[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const many = volunteers.length > 1;

  async function remove() {
    setPending(true);
    setError(null);
    const r = await fetch("/api/volunteers", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: volunteers.map((v) => v.id), confirmed: affected !== null }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) return onDeleted(data?.message ?? "Gelöscht.");
    setPending(false);
    if (data?.affected) setAffected(data.affected);
    else setError(data?.error ?? "Löschen fehlgeschlagen.");
  }

  return (
    <Modal
      title={
        affected ? "Noch für Schichten eingeteilt" : many ? `${volunteers.length} Personen löschen?` : "Person löschen?"
      }
      onClose={onClose}
    >
      <ul className="max-h-60 space-y-1 overflow-y-auto">
        {affected
          ? affected.map((a, i) => (
              <li key={i}>
                <strong>{a.name}</strong>: {a.shifts} {a.shifts === 1 ? "kommende Schicht" : "kommende Schichten"}
              </li>
            ))
          : volunteers.map((v) => (
              <li key={v.id}>
                <strong>{v.fullName}</strong>
              </li>
            ))}
      </ul>
      <p className={mutedText}>
        {affected
          ? "Diese Plätze werden wieder frei. Die Betroffenen werden nicht automatisch informiert, bitte gib ihnen selbst Bescheid."
          : `${many ? "Die Personen werden" : "Die Person wird"} aus dem Helfer-Pool und allen Schichtplänen entfernt, auch aus vergangenen. Ein Benutzerkonto bleibt bestehen. Das lässt sich nicht rückgängig machen.`}
      </p>
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary h-10" onClick={onClose}>
          Abbrechen
        </button>
        <button
          type="button"
          disabled={pending}
          className="h-10 bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          onClick={() => void remove()}
        >
          {pending ? "Wird gelöscht…" : affected ? "Trotzdem löschen" : "Löschen"}
        </button>
      </div>
    </Modal>
  );
}
