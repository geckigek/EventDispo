"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { mutedText } from "@/components/structure/styles";

/** Trägt eine Zusage ein, die am Telefon oder im Gespräch gegeben wurde. */
export function ConfirmShiftDialog({
  slotId,
  volunteer,
  shift,
  canMail,
  onClose,
  onSaved,
}: {
  slotId: string;
  volunteer: { id: string; fullName: string };
  shift: string;
  /** Bei vergangenen Tagen wird keine Bestätigung mehr verschickt. */
  canMail: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [sendMail, setSendMail] = useState(canMail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/slots/${slotId}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ volunteerId: volunteer.id, sendMail }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) {
      if (data?.mail === "failed") alert("Die Zusage ist gespeichert, aber die E-Mail konnte nicht gesendet werden.");
      if (data?.mail === "skipped") {
        alert("Die Zusage ist gespeichert. Es wurde keine E-Mail verschickt, weil der Versand nicht eingerichtet ist.");
      }
      onSaved();
      return;
    }
    setBusy(false);
    setError(data?.error ?? "Speichern fehlgeschlagen.");
  }

  return (
    <Modal title="Zusage eintragen" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="break-words">
          <strong>{volunteer.fullName}</strong> hat persönlich oder am Telefon zugesagt und wird fest eingeteilt:
          <span className="mt-1 block text-slate-600 dark:text-slate-400">{shift}</span>
        </p>
        {canMail && (
          <div>
            <label className="flex cursor-pointer items-center gap-3 font-medium">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={sendMail}
                onChange={(e) => setSendMail(e.target.checked)}
              />
              Bestätigung per E-Mail schicken
            </label>
            <p className={`mt-1 pl-8 ${mutedText}`}>Mit den Schichtdaten und einem Link zum Absagen.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary h-10" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn-primary h-10" disabled={busy}>
            {busy ? "Wird gespeichert…" : "Zusage eintragen"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
