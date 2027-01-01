"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setSent(true);
      else setError(j.error ?? "Anfrage fehlgeschlagen.");
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Passwort vergessen</h1>
      {sent ? (
        <div role="status" className="mt-4 space-y-3 text-slate-700">
          <p>
            Gibt es ein Konto mit <strong className="break-all">{email}</strong>, erhältst du gleich eine E-Mail mit
            einem Link. Er gilt eine Stunde.
          </p>
          <p>Nichts angekommen? Sieh im Spam-Ordner nach oder wende dich an deinen Verein.</p>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-5">
          <p className="text-slate-700">
            Gib die E-Mail-Adresse deines Kontos ein. Du bekommst einen Link, über den du ein neues Passwort festlegst.
          </p>
          <label className="block text-sm font-medium text-slate-700">
            E-Mail
            <input
              type="email"
              autoComplete="username"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-12 w-full border border-slate-400 bg-white px-3 text-base text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <button type="submit" disabled={pending} className="btn-primary h-12 w-full text-base">
            {pending ? "Bitte warten…" : "Link anfordern"}
          </button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link href="/login" className="font-medium text-brand-blue hover:underline dark:text-sky-400">
          Zurück zur Anmeldung
        </Link>
      </p>
    </div>
  );
}
