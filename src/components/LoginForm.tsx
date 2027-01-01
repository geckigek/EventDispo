"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";
const inputClass =
  "mt-1.5 h-12 w-full border border-slate-400 bg-white px-3 text-base text-slate-900 outline-none focus:border-brand-blue focus:ring-1 focus:ring-brand-blue dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error ?? "Anmeldung fehlgeschlagen");
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5">
      <div>
        <label className={labelClass} htmlFor="email">
          E-Mail
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          Helfer: die beim Verein hinterlegte Adresse
        </p>
      </div>
      <div>
        <label className={labelClass} htmlFor="password">
          Passwort
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${inputClass} pr-28`}
          />
          <button
            type="button"
            aria-label={showPassword ? "Passwort verbergen" : "Passwort anzeigen"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute bottom-0 right-0 h-12 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            {showPassword ? "Verbergen" : "Anzeigen"}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary h-12 w-full text-base">
        {pending ? "Bitte warten…" : "Anmelden"}
      </button>
      <p className="text-sm">
        <Link href="/passwort-vergessen" className="font-medium text-brand-blue hover:underline dark:text-sky-400">
          Passwort vergessen?
        </Link>
      </p>
    </form>
  );
}
