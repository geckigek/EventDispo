"use client";

import { useCallback, useEffect, useState } from "react";
import {
  SMTP_ENCRYPTION_LABELS,
  SMTP_ENCRYPTION_MODES,
  type SmtpEncryptionMode,
} from "@/lib/smtp-encryption";

type SmtpState = {
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpFrom: string;
  smtpEncryption: SmtpEncryptionMode;
  smtpPass: string;
  smtpPassSet: boolean;
  smtpPassUnreadable: boolean;
};

function normalizeEncryption(v: string | null | undefined): SmtpEncryptionMode {
  return SMTP_ENCRYPTION_MODES.includes(v as SmtpEncryptionMode)
    ? (v as SmtpEncryptionMode)
    : "STARTTLS";
}

export default function AdminSmtpPage() {
  const [form, setForm] = useState<SmtpState>({
    smtpHost: "",
    smtpPort: "",
    smtpUser: "",
    smtpFrom: "",
    smtpEncryption: "STARTTLS",
    smtpPass: "",
    smtpPassSet: false,
    smtpPassUnreadable: false,
  });
  const [testTo, setTestTo] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [testPending, setTestPending] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/smtp", { credentials: "include" });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return;
    setForm({
      smtpHost: data.smtpHost ?? "",
      smtpPort: data.smtpPort != null ? String(data.smtpPort) : "",
      smtpUser: data.smtpUser ?? "",
      smtpFrom: data.smtpFrom ?? "",
      smtpEncryption: normalizeEncryption(data.smtpEncryption),
      smtpPass: "",
      smtpPassSet: !!data.smtpPassSet,
      smtpPassUnreadable: !!data.smtpPassUnreadable,
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setMsg(null);
    setErr(null);
    setPending(true);
    try {
      let smtpPort: number | null = null;
      if (form.smtpPort.trim() !== "") {
        const n = Number.parseInt(form.smtpPort.trim(), 10);
        if (Number.isNaN(n) || n < 1 || n > 65535) {
          setErr("Port muss zwischen 1 und 65535 liegen.");
          return;
        }
        smtpPort = n;
      }
      const body: Record<string, unknown> = {
        smtpHost: form.smtpHost.trim() === "" ? null : form.smtpHost.trim(),
        smtpUser: form.smtpUser.trim() === "" ? null : form.smtpUser.trim(),
        smtpFrom: form.smtpFrom.trim() === "" ? null : form.smtpFrom.trim(),
        smtpPort,
        smtpEncryption: form.smtpEncryption,
      };
      if (form.smtpPass.trim().length > 0) {
        body.smtpPass = form.smtpPass;
      }
      const r = await fetch("/api/admin/smtp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(typeof data.error === "string" ? data.error : "Speichern fehlgeschlagen.");
        return;
      }
      setMsg("SMTP-Einstellungen gespeichert.");
      setForm((f) => ({ ...f, smtpPass: "", smtpPassSet: !!data.smtpPassSet }));
      await load();
    } finally {
      setPending(false);
    }
  }

  async function sendTestMail() {
    setMsg(null);
    setErr(null);
    setTestPending(true);
    try {
      const r = await fetch("/api/admin/smtp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ to: testTo.trim() }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(typeof data.error === "string" ? data.error : "Testmail fehlgeschlagen.");
        return;
      }
      setMsg(typeof data.message === "string" ? data.message : "Testmail wurde versendet.");
    } finally {
      setTestPending(false);
    }
  }

  async function clearStoredPassword() {
    setMsg(null);
    setErr(null);
    setPending(true);
    try {
      const r = await fetch("/api/admin/smtp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ clearSmtpPass: true }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(typeof data.error === "string" ? data.error : "Aktion fehlgeschlagen.");
        return;
      }
      setMsg("Gespeichertes SMTP-Passwort wurde entfernt.");
      setForm((f) => ({ ...f, smtpPass: "", smtpPassSet: false }));
      await load();
    } finally {
      setPending(false);
    }
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-blue dark:focus:ring-brand-blue/25";
  const label = "flex flex-col gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">SMTP / E-Mail-Versand</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Zum Versand von Einladungen und Benachrichtigungen. Werte hier überschreiben pro Feld die Umgebungsvariablen{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">SMTP_*</code>, falls gesetzt.
          Leere Felder greifen auf <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">.env</code>{" "}
          zurück.
        </p>
      </div>

      {msg && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          {err}
        </p>
      )}

      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <label className={`${label} sm:col-span-2`}>
            <span>SMTP-Server (Host)</span>
            <input
              value={form.smtpHost}
              onChange={(e) => setForm((f) => ({ ...f, smtpHost: e.target.value }))}
              className={field}
              placeholder="z. B. smtp.example.com"
              autoComplete="off"
            />
          </label>
          <label className={label}>
            <span>Port</span>
            <input
              value={form.smtpPort}
              onChange={(e) => setForm((f) => ({ ...f, smtpPort: e.target.value }))}
              className={field}
              placeholder="587 (leer = Standard oder .env)"
              inputMode="numeric"
              autoComplete="off"
            />
          </label>
          <label className={label}>
            <span>Verschlüsselung</span>
            <select
              value={form.smtpEncryption}
              onChange={(e) =>
                setForm((f) => ({ ...f, smtpEncryption: e.target.value as SmtpEncryptionMode }))
              }
              className={field}
            >
              {SMTP_ENCRYPTION_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {SMTP_ENCRYPTION_LABELS[mode]}
                </option>
              ))}
            </select>
            <span className="text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
              Wird in der Datenbank gespeichert. Ohne Eintrag in der DB gilt{" "}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">SMTP_ENCRYPTION</code> in der{" "}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env</code> bzw. Port 465 → SSL.
            </span>
          </label>
          <label className={`${label} sm:col-span-2`}>
            <span>Absender (From)</span>
            <input
              value={form.smtpFrom}
              onChange={(e) => setForm((f) => ({ ...f, smtpFrom: e.target.value }))}
              className={field}
              placeholder="EventDispo <noreply@example.com>"
              autoComplete="off"
            />
          </label>
          <label className={`${label} sm:col-span-2`}>
            <span>Benutzername</span>
            <input
              value={form.smtpUser}
              onChange={(e) => setForm((f) => ({ ...f, smtpUser: e.target.value }))}
              className={field}
              placeholder="SMTP-Login"
              autoComplete="off"
            />
          </label>
          <label className={`${label} sm:col-span-2`}>
            <span>Passwort</span>
            <input
              type="password"
              value={form.smtpPass}
              onChange={(e) => setForm((f) => ({ ...f, smtpPass: e.target.value }))}
              className={field}
              placeholder={form.smtpPassSet ? "Neues Passwort (leer = unverändert)" : "optional, falls nicht in .env"}
              autoComplete="new-password"
            />
            {form.smtpPassUnreadable ? (
              <span className="text-xs font-medium leading-relaxed text-red-700 dark:text-red-400">
                Das gespeicherte Passwort ist nicht mehr lesbar, weil SESSION_SECRET geändert wurde. Bitte gib es neu ein.
              </span>
            ) : form.smtpPassSet ? (
              <span className="text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                Es ist ein Passwort verschlüsselt gespeichert. Leer lassen, um es beizubehalten.
              </span>
            ) : (
              <span className="text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                Ohne Eintrag wird <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">SMTP_PASS</code> aus der
                Umgebung verwendet, falls vorhanden.
              </span>
            )}
          </label>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-6 dark:border-slate-600/80 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              disabled={pending}
              onClick={() => void save()}
              className="inline-flex items-center justify-center rounded-lg bg-brand-blue px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0047d6] focus:outline-none focus:ring-2 focus:ring-brand-blue/40 disabled:opacity-50"
            >
              {pending ? "Speichern…" : "Speichern"}
            </button>
            {form.smtpPassSet ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => void clearStoredPassword()}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Passwort in DB entfernen
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Testmail</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sendet eine kurze Testmail über die aktuelle SMTP-Konfiguration (gespeicherte Einstellungen und Passwort – ggf.
          zuerst „Speichern“). Bei Fehlern erscheint die Meldung des Mailservers.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className={`${label} flex-1`}>
            <span>Empfänger-Adresse</span>
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              className={field}
              placeholder="deine@adresse.de"
              autoComplete="email"
            />
          </label>
          <button
            type="button"
            disabled={testPending || pending || !testTo.trim()}
            onClick={() => void sendTestMail()}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {testPending ? "Senden…" : "Testmail senden"}
          </button>
        </div>
      </div>
    </div>
  );
}
