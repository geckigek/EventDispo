"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const inputClass =
  "mt-1.5 h-12 w-full border border-slate-400 bg-white px-3 text-base text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100";

export function NewPasswordForm({ token, initiallyValid }: { token: string; initiallyValid: boolean }) {
  const [state, setState] = useState<"form" | "done" | "expired">(initiallyValid ? "form" : "expired");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== repeat) {
      setError("Die beiden Passwörter stimmen nicht überein.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const r = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setState("done");
      else if (j.expired) setState("expired");
      else setError(j.error ?? "Speichern fehlgeschlagen.");
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setPending(false);
    }
  }

  if (state === "expired") {
    return (
      <div className="mx-auto max-w-sm">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Link nicht mehr gültig</h1>
        <p className="mt-4 text-slate-700">
          Der Link ist abgelaufen oder wurde schon verwendet. Hast du mehrere E-Mails bekommen, gilt nur der neueste.
        </p>
        <Link href="/passwort-vergessen" className="btn-primary mt-6 h-12 w-full text-base">
          Neuen Link anfordern
        </Link>
      </div>
    );
  }

  if (state === "done") {
    return (
      <div className="mx-auto max-w-sm" role="status">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Passwort gespeichert</h1>
        <p className="mt-4 text-slate-700">
          Du kannst dich jetzt mit dem neuen Passwort anmelden. Auf allen Geräten wurdest du abgemeldet.
        </p>
        <Link href="/login" className="btn-primary mt-6 h-12 w-full text-base">
          Zur Anmeldung
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Neues Passwort festlegen</h1>
      <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-5">
        <label className="block text-sm font-medium text-slate-700">
          Neues Passwort
          <input
            type="password"
            autoComplete="new-password"
            autoFocus
            required
            minLength={8}
            maxLength={200}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          <span className="mt-1.5 block text-xs font-normal text-slate-500 dark:text-slate-400">Mindestens 8 Zeichen</span>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Passwort wiederholen
          <input
            type="password"
            autoComplete="new-password"
            required
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn-primary h-12 w-full text-base">
          {pending ? "Wird gespeichert…" : "Passwort speichern"}
        </button>
      </form>
    </div>
  );
}
