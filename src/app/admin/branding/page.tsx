"use client";

import { useCallback, useEffect, useState } from "react";

export default function AdminBrandingPage() {
  const [menuLogoPath, setMenuLogoPath] = useState("");
  const [faviconPath, setFaviconPath] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/branding", { credentials: "include" });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return;
    setMenuLogoPath(data.menuLogoPath ?? "");
    setFaviconPath(data.faviconPath ?? "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function upload(kind: "favicon" | "logo", file: File | null) {
    if (!file) return;
    setMsg(null);
    setErr(null);
    setPending(true);
    try {
      const fd = new FormData();
      fd.set("kind", kind);
      fd.set("file", file);
      const r = await fetch("/api/admin/branding/upload", { method: "POST", credentials: "include", body: fd });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(data.error ?? "Upload fehlgeschlagen.");
        return;
      }
      setMsg(kind === "favicon" ? "Favicon gespeichert." : "Logo gespeichert.");
      await load();
    } finally {
      setPending(false);
    }
  }

  async function clearField(field: "menuLogoPath" | "faviconPath") {
    setMsg(null);
    setErr(null);
    setPending(true);
    try {
      const body =
        field === "menuLogoPath" ? { menuLogoPath: null } : { faviconPath: null };
      const r = await fetch("/api/admin/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(data.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setMsg("Zurückgesetzt.");
      await load();
    } finally {
      setPending(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Branding &amp; Favicon</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Das Logo erscheint oben links auf schwarzem Grund (sofern gesetzt). Favicon wird als Seiten-Icon verwendet. Erlaubt: PNG, SVG,
          JPEG, WebP (Logo); für Favicon zusätzlich ICO. Max. 2 MB.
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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Menü-Logo</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Aktuell: {menuLogoPath || "—"}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept="image/png,image/svg+xml,image/jpeg,image/webp"
            disabled={pending}
            className="text-sm"
            onChange={(e) => void upload("logo", e.target.files?.[0] ?? null)}
          />
          {menuLogoPath ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => void clearField("menuLogoPath")}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
            >
              Logo entfernen
            </button>
          ) : null}
        </div>
        {menuLogoPath && origin ? (
          <div className="mt-4 rounded border border-slate-200 bg-sidebar p-4 dark:border-slate-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={menuLogoPath} alt="Vorschau" className="max-h-16 w-auto object-contain" />
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Favicon</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Aktuell: {faviconPath || "—"}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/jpeg,.ico"
            disabled={pending}
            className="text-sm"
            onChange={(e) => void upload("favicon", e.target.files?.[0] ?? null)}
          />
          {faviconPath ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => void clearField("faviconPath")}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
            >
              Favicon entfernen
            </button>
          ) : null}
        </div>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Nach dem Upload ggf. Seite neu laden, damit das Tab-Icon aktualisiert wird.
        </p>
      </section>
    </div>
  );
}
