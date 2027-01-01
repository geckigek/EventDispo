"use client";

import { useCallback, useEffect, useState } from "react";
import { CONFIGURABLE_ROLES } from "@/lib/configurable-roles";

function roleColumnLabel(role: string): string {
  if (role === "EVENT_PLANNER") return "Eventplaner";
  if (role === "EVENT_ADMIN") return "Event-Admin";
  if (role === "HELPER") return "Helfer";
  return role;
}

type Matrix = Record<string, string[]>;

type ApiData = {
  matrix: Matrix;
  permissionLabels: Record<string, string>;
  allPermissions: string[];
};

export default function AdminPermissionsPage() {
  const [data, setData] = useState<ApiData | null>(null);
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/role-permissions", { credentials: "include" });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.allPermissions) {
      setErr("Konnte Berechtigungen nicht laden.");
      return;
    }
    setData(j as ApiData);
    setMatrix({ ...j.matrix });
    setErr(null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(role: string, perm: string) {
    setMatrix((m) => {
      if (!m) return m;
      const cur = new Set(m[role] ?? []);
      if (cur.has(perm)) cur.delete(perm);
      else cur.add(perm);
      return { ...m, [role]: Array.from(cur) };
    });
  }

  async function save() {
    if (!matrix) return;
    setMsg(null);
    setErr(null);
    setPending(true);
    try {
      const r = await fetch("/api/admin/role-permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ matrix }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error ?? "Speichern fehlgeschlagen.");
        return;
      }
      setMsg(j.message ?? "Gespeichert.");
      await load();
    } finally {
      setPending(false);
    }
  }

  if (!data || !matrix) {
    return <p className="text-slate-600 dark:text-slate-400">{err ?? "Lade…"}</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Rollen &amp; Rechte</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          <strong className="font-medium text-slate-800 dark:text-slate-200">Administratoren</strong> haben immer alle
          Rechte. Hier konfigurierst du Eventplaner, Event-Admin und Helfer.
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

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left dark:border-slate-600 dark:bg-slate-800/80">
              <th className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">Berechtigung</th>
              {CONFIGURABLE_ROLES.map((role) => (
                <th key={role} className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">
                  {roleColumnLabel(role)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.allPermissions.map((perm) => (
              <tr key={perm} className="border-b border-slate-100 dark:border-slate-700">
                <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                  {data.permissionLabels[perm] ?? perm}
                </td>
                {CONFIGURABLE_ROLES.map((role) => (
                  <td key={`${role}-${perm}`} className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={(matrix[role] ?? []).includes(perm)}
                      onChange={() => toggle(role, perm)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        disabled={pending}
        onClick={() => void save()}
        className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:bg-[#0047d6] disabled:opacity-50"
      >
        {pending ? "Speichern…" : "Speichern"}
      </button>
    </div>
  );
}
