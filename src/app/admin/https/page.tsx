"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import type { CheckState, HttpsStatus } from "@/lib/https-status";

const STATE: Record<CheckState | "off", { icon: IconName; label: string; className: string }> = {
  ok: { icon: "check", label: "In Ordnung", className: "text-emerald-700 dark:text-emerald-400" },
  warn: { icon: "alert", label: "Hinweis", className: "text-amber-700 dark:text-amber-400" },
  error: { icon: "close", label: "Fehler", className: "text-red-700 dark:text-red-400" },
  off: { icon: "alert", label: "Nicht eingerichtet", className: "text-slate-500 dark:text-slate-400" },
};

const code = "bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-900";

/** Aus einer eingefügten Adresse nur die Domain übernehmen. */
function toDomain(input: string): string {
  return input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/:?#\s].*$/, "");
}

function SetupGuide({ domain }: { domain: string | null }) {
  const [input, setInput] = useState(domain ?? "");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const env = `DOMAIN=${toDomain(input) || "dispo.example.org"}\nCOMPOSE_PROFILES=https\nAPP_URL=https://\${DOMAIN}`;

  async function copy() {
    // Die Zwischenablage ist nur über HTTPS oder localhost verfügbar.
    try {
      await navigator.clipboard.writeText(env);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <section className="panel">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">HTTPS einrichten</h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        Der mitgelieferte Caddy-Dienst holt ein kostenloses Zertifikat von Let&apos;s Encrypt und erneuert es
        automatisch. Die Einrichtung erfolgt auf dem Server.
      </p>
      <ol className="mt-5 max-w-2xl list-decimal space-y-5 pl-5 text-sm text-slate-700 dark:text-slate-300">
        <li>
          Leg beim Domain-Anbieter einen A-Eintrag an, der auf die öffentliche IP-Adresse des Servers zeigt, und gib die
          Ports 80 und 443 in Firewall und Router frei.
        </li>
        <li>
          <label htmlFor="domain">Gib deine Domain ein:</label>
          <input
            id="domain"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setCopied(null);
            }}
            placeholder="dispo.example.org"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="mt-2 block w-full border border-slate-400 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-100"
          />
        </li>
        <li>
          Trag diese Zeilen in die Datei <code className={code}>.env</code> neben der Compose-Datei ein. Eine vorhandene{" "}
          <code className={code}>APP_URL</code> ersetzt du dabei.
          <pre className="mt-2 overflow-x-auto bg-slate-100 p-3 text-xs leading-relaxed text-slate-900 dark:bg-slate-900 dark:text-slate-100">
            {env}
          </pre>
          <div className="mt-2 flex items-center gap-3">
            <button type="button" onClick={() => void copy()} className="btn-secondary">
              Zeilen kopieren
            </button>
            <span role="status" className="text-slate-600 dark:text-slate-400">
              {copied === "yes" && "Kopiert."}
              {copied === "failed" && "Bitte von Hand markieren und kopieren."}
            </span>
          </div>
        </li>
        <li>
          Starte die Anwendung auf dem Server neu:
          <pre className="mt-2 overflow-x-auto bg-slate-100 p-3 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">
            docker compose -f docker-compose.prod.yml up -d
          </pre>
        </li>
      </ol>
      <p className="mt-5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        Du nutzt schon einen eigenen Reverse Proxy mit HTTPS? Dann trag nur die vollständige Adresse als{" "}
        <code className={code}>APP_URL</code> ein und lass die beiden anderen Zeilen weg.
      </p>
    </section>
  );
}

export default function AdminHttpsPage() {
  const [status, setStatus] = useState<HttpsStatus | null>(null);
  const [pending, setPending] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPending(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/https", { credentials: "include" });
      const data = await r.json().catch(() => ({}));
      if (r.ok) setStatus(data);
      else setErr(data.error ?? "Prüfung fehlgeschlagen.");
    } catch {
      setErr("Server nicht erreichbar. Bitte versuche es erneut.");
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const s = status && STATE[status.state];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Domain &amp; HTTPS</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Zeigt, ob die Anwendung verschlüsselt erreichbar ist. Das Zertifikat schützt Oberfläche und Schnittstellen
            gleichermaßen.
          </p>
        </div>
        <button type="button" disabled={pending} onClick={() => void load()} className="btn-secondary">
          {pending ? "Wird geprüft…" : "Erneut prüfen"}
        </button>
      </div>

      {err && (
        <p role="alert" className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          {err}
        </p>
      )}

      {!status && pending && <p className="text-sm text-slate-600 dark:text-slate-400">Domain und Zertifikat werden geprüft…</p>}

      {status && s && (
        <section className="panel" aria-busy={pending}>
          <div className="flex items-start gap-3">
            <Icon name={s.icon} className={`mt-0.5 h-6 w-6 ${s.className}`} />
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{status.title}</h2>
              <p className="mt-0.5 break-all text-sm text-slate-600 dark:text-slate-400">{status.appUrl}</p>
            </div>
          </div>
          {status.checks.length > 0 && (
            <ul className="mt-5 divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-700 dark:border-slate-700">
              {status.checks.map((c) => (
                <li key={c.label} className="flex gap-3 py-4">
                  <span className={STATE[c.state].className}>
                    <Icon name={STATE[c.state].icon} />
                    <span className="sr-only">{STATE[c.state].label}:</span>
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{c.label}</p>
                    <p className="mt-0.5 break-words text-slate-700 dark:text-slate-300">{c.detail}</p>
                    {c.hint && <p className="mt-1 break-words text-slate-500 dark:text-slate-400">{c.hint}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {status.checks.length > 0 && (
            <p className="border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Die Prüfung läuft auf dem Server selbst. Ob die Adresse auch von außen erreichbar ist, siehst du am
              sichersten mit dem Handy über das Mobilfunknetz.
            </p>
          )}
        </section>
      )}

      {status && (status.state === "off" || status.state === "error") && <SetupGuide domain={status.domain} />}
    </div>
  );
}
