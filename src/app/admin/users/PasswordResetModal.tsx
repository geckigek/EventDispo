"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";

/** Ohne leicht verwechselbare Zeichen wie 0/O und 1/l; 32 Zeichen, damit jedes gleich wahrscheinlich ist. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

function generatePassword(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ALPHABET[b % ALPHABET.length]);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export function PasswordResetModal({
  user,
  onClose,
}: {
  user: { id: string; name: string; email: string };
  onClose: () => void;
}) {
  const [password, setPassword] = useState(generatePassword);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await fetch(`/api/admin/users/${user.id}/password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setDone(true);
      else setError(j.error ?? "Zurücksetzen fehlgeschlagen.");
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  if (done) {
    return (
      <Modal title="Passwort wurde zurückgesetzt" onClose={onClose}>
        <p>
          Teile {user.name} das neue Passwort auf sicherem Weg mit. Nach dem Schließen wird es nicht mehr angezeigt.
        </p>
        <p className="select-all break-all bg-slate-100 p-3 font-mono text-base dark:bg-slate-900">{password}</p>
        <p role="status" className="text-slate-600 dark:text-slate-400">
          {copied === "yes" && "Kopiert."}
          {copied === "failed" && "Bitte von Hand markieren und kopieren."}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => void copy()} className="btn-secondary">
            Passwort kopieren
          </button>
          <button type="button" onClick={onClose} className="btn-primary">
            Fertig
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Passwort zurücksetzen" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="break-words">
          Neues Passwort für {user.name} ({user.email}). Das bisherige gilt danach nicht mehr, und die Person wird auf
          allen Geräten abgemeldet.
        </p>
        <label className="block font-medium">
          Neues Passwort
          <input
            required
            minLength={8}
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5 block w-full border border-slate-400 bg-white px-3 py-2.5 font-mono text-slate-900 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-100"
          />
          <span className="mt-1.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
            Zufällig erzeugt, du kannst es ändern (mindestens 8 Zeichen).
          </span>
        </label>
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Abbrechen
          </button>
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? "Wird gespeichert…" : "Passwort zurücksetzen"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
