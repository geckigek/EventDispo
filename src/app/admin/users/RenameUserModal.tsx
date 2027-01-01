"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { inputClass, labelClass, mutedText } from "@/components/structure/styles";

export function RenameUserModal({
  user,
  onClose,
  onSaved,
}: {
  user: { id: string; firstName: string; lastName: string; volunteer: unknown };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName }),
    }).catch(() => null);
    if (r?.ok) return onSaved();
    const data = await r?.json().catch(() => null);
    setBusy(false);
    setError(data?.error ?? "Speichern fehlgeschlagen.");
  }

  return (
    <Modal title="Namen ändern" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="rename-first" className={labelClass}>
            Vorname
          </label>
          <input
            id="rename-first"
            className={inputClass}
            maxLength={100}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="rename-last" className={labelClass}>
            Nachname
          </label>
          <input
            id="rename-last"
            className={inputClass}
            maxLength={100}
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>
        {!!user.volunteer && <p className={mutedText}>Der verknüpfte Helfer-Eintrag wird mit angepasst.</p>}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary h-10" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn-primary h-10" disabled={busy}>
            Speichern
          </button>
        </div>
      </form>
    </Modal>
  );
}
