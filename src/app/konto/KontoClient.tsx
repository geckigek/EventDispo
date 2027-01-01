"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

type UserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  phone: string | null;
};

function roleLabel(role: string): string {
  const m: Record<string, string> = {
    ADMIN: "Administrator",
    EVENT_PLANNER: "Eventplaner",
    EVENT_ADMIN: "Event-Admin",
    HELPER: "Helfer",
  };
  return m[role] ?? role;
}

export default function KontoClient({ initialUser }: { initialUser: UserRow }) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialUser.firstName);
  const [lastName, setLastName] = useState(initialUser.lastName);
  const [email, setEmail] = useState(initialUser.email);
  const [phone, setPhone] = useState(initialUser.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPassword2, setNewPassword2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setFirstName(initialUser.firstName);
    setLastName(initialUser.lastName);
    setEmail(initialUser.email);
    setPhone(initialUser.phone ?? "");
  }, [initialUser.firstName, initialUser.lastName, initialUser.email, initialUser.phone]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);

    const payload: {
      name?: { firstName: string; lastName: string };
      email?: string;
      phone?: string;
      currentPassword?: string;
      newPassword?: string;
    } = {};

    if (firstName.trim() !== initialUser.firstName || lastName.trim() !== initialUser.lastName) {
      payload.name = { firstName, lastName };
    }
    if (email.trim().toLowerCase() !== initialUser.email.toLowerCase()) {
      payload.email = email.trim();
    }
    const phoneTrim = phone.trim();
    if (phoneTrim !== (initialUser.phone ?? "")) {
      payload.phone = phoneTrim;
    }

    if (newPassword.length > 0 || newPassword2.length > 0) {
      if (newPassword !== newPassword2) {
        setErr("Die neuen Passwörter stimmen nicht überein.");
        return;
      }
      if (newPassword.length < 8) {
        setErr("Neues Passwort mindestens 8 Zeichen.");
        return;
      }
      payload.newPassword = newPassword;
    }

    const needsCurrentPw = payload.email !== undefined || payload.newPassword !== undefined;
    if (needsCurrentPw && !currentPassword) {
      setErr("Bitte das aktuelle Passwort eingeben (erforderlich für E-Mail- oder Passwort-Änderung).");
      return;
    }
    if (needsCurrentPw) {
      payload.currentPassword = currentPassword;
    }

    const hasChanges =
      payload.name !== undefined ||
      payload.email !== undefined ||
      payload.phone !== undefined ||
      payload.newPassword !== undefined;
    if (!hasChanges) {
      setMsg("Keine Änderungen.");
      return;
    }

    setPending(true);
    try {
      const r = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(data.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setMsg(data.message ?? "Gespeichert.");
      if (data.user) {
        setEmail(data.user.email);
        setFirstName(data.user.firstName);
        setLastName(data.user.lastName);
        setPhone(data.user.phone ?? "");
      }
      setCurrentPassword("");
      setNewPassword("");
      setNewPassword2("");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Mein Konto</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Name, E-Mail, Telefon und Passwort. Rolle:{" "}
          <span className="font-medium text-slate-800 dark:text-slate-200">{roleLabel(initialUser.role)}</span>
        </p>
      </div>

      {err && (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          {err}
        </p>
      )}
      {msg && (
        <p
          className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
          role="status"
        >
          {msg}
        </p>
      )}

      <form
        onSubmit={saveProfile}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="first-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Vorname
            </label>
            <input
              id="first-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
              autoComplete="given-name"
              maxLength={100}
            />
          </div>
          <div>
            <label htmlFor="last-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Nachname
            </label>
            <input
              id="last-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
              autoComplete="family-name"
              maxLength={100}
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">E-Mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
            autoComplete="email"
            required
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Änderung nur mit aktuellem Passwort. Ist dein Konto mit einem Helfer-Eintrag verknüpft, werden
            Name, E-Mail und Telefon dort mit angepasst.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Telefon (optional)</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
            autoComplete="tel"
          />
        </div>

        <div className="border-t border-slate-100 pt-6 dark:border-slate-600">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Passwort ändern</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Leer lassen, wenn du das Passwort nicht ändern willst.
          </p>
          <label className="mt-3 block text-sm font-medium text-slate-700 dark:text-slate-200">Neues Passwort</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
            autoComplete="new-password"
            minLength={8}
          />
          <label className="mt-3 block text-sm font-medium text-slate-700 dark:text-slate-200">
            Neues Passwort wiederholen
          </label>
          <input
            type="password"
            value={newPassword2}
            onChange={(e) => setNewPassword2(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
            autoComplete="new-password"
          />
        </div>

        <div className="border-t border-slate-100 pt-6 dark:border-slate-600">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Aktuelles Passwort</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25"
            autoComplete="current-password"
            placeholder="Bei E-Mail- oder Passwort-Änderung erforderlich"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0047d6] disabled:opacity-50"
        >
          {pending ? "Speichern…" : "Änderungen speichern"}
        </button>
      </form>
    </div>
  );
}
