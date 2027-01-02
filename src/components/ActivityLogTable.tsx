"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ACTIVITY_GROUPS,
  EVENT_ACTIVITY_GROUPS,
  activityLabel,
  type ActivityGroup,
  type ActivityPage,
  type ActivityRow,
  type ActivityVia,
} from "@/lib/activity-labels";

const NO_FILTERS = { q: "", action: "", event: "", from: "", to: "" };
type Filters = typeof NO_FILTERS;

const VIA: Record<ActivityVia, string | null> = {
  app: null,
  link: "über Link in der E-Mail",
  system: "automatisch",
  ai: "über KI-Anbindung",
};

const dateFormat = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", timeStyle: "medium" });

const fieldClass =
  "mt-1 h-10 w-full border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300";
const cellClass = "px-3 py-3 align-top";

/** Protokoll mit Filtern. Mit `events` für alle Veranstaltungen, sonst nur für eine. */
export function ActivityLogTable({ endpoint, events }: { endpoint: string; events?: { id: string; name: string }[] }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [rows, setRows] = useState<ActivityRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groups = events ? (Object.keys(ACTIVITY_GROUPS) as ActivityGroup[]) : EVENT_ACTIVITY_GROUPS;
  const filtered = Object.values(filters).some(Boolean);
  const set = (change: Partial<Filters>) => setFilters((f) => ({ ...f, ...change }));

  async function fetchPage(cursor: string, signal?: AbortSignal): Promise<ActivityPage> {
    const r = await fetch(`${endpoint}?${new URLSearchParams({ ...filters, cursor })}`, { signal });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error ?? "Das Protokoll konnte nicht geladen werden.");
    return data;
  }

  useEffect(() => {
    const abort = new AbortController();
    // Kurz warten, damit beim Tippen nicht jeder Buchstabe eine Anfrage auslöst.
    const timer = window.setTimeout(() => {
      fetchPage("", abort.signal)
        .then((page) => {
          setRows(page.rows);
          setNext(page.next);
          setError(null);
        })
        .catch((e) => {
          if (!abort.signal.aborted) setError(e.message);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, filters]);

  async function loadMore() {
    if (!next) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(next);
      setRows((r) => [...(r ?? []), ...page.rows]);
      setNext(page.next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Laden fehlgeschlagen.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="panel">
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className={`grid gap-4 sm:grid-cols-2 ${events ? "xl:grid-cols-[2fr_1.5fr_1.5fr_1fr_1fr]" : "xl:grid-cols-[2fr_1.5fr_1fr_1fr]"}`}
      >
        <label className={labelClass}>
          Suche
          <input
            type="search"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Person, Station, Datum …"
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Aktion
          <select value={filters.action} onChange={(e) => set({ action: e.target.value })} className={fieldClass}>
            <option value="">Alle Aktionen</option>
            {groups.map((g) => (
              <optgroup key={g} label={ACTIVITY_GROUPS[g].label}>
                <option value={g}>Alles zu: {ACTIVITY_GROUPS[g].label}</option>
                {Object.entries(ACTIVITY_GROUPS[g].actions).map(([action, label]) => (
                  <option key={action} value={action}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {events && (
          <label className={labelClass}>
            Veranstaltung
            <select value={filters.event} onChange={(e) => set({ event: e.target.value })} className={fieldClass}>
              <option value="">Alle Veranstaltungen</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={labelClass}>
          Von
          <input
            type="date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(e) => set({ from: e.target.value })}
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Bis
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(e) => set({ to: e.target.value })}
            className={fieldClass}
          />
        </label>
      </form>
      {filtered && (
        <button
          type="button"
          onClick={() => setFilters(NO_FILTERS)}
          className="mt-3 text-sm font-medium text-slate-900 underline dark:text-slate-100"
        >
          Filter zurücksetzen
        </button>
      )}

      {error && (
        <p role="alert" className="mt-6 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}

      {rows === null ? (
        !error && <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">Lade Protokoll…</p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
          {filtered
            ? "Keine Einträge zu diesen Filtern."
            : "Noch keine Einträge. Festgehalten wird alles ab der Aktualisierung auf diese Version."}
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm text-slate-700 dark:text-slate-300">
            <thead>
              <tr className="border-b border-slate-300 text-slate-900 dark:border-slate-600 dark:text-slate-100">
                {["Zeit", "Wer", "Aktion", "Betrifft", "Schicht und Details", ...(events ? ["Veranstaltung"] : [])].map(
                  (h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const at = new Date(r.createdAt);
                return (
                  <tr key={r.id} className="border-b border-slate-200 dark:border-slate-700">
                    <td className={`${cellClass} whitespace-nowrap tabular-nums`}>
                      {dateFormat.format(at)}
                      <span className="block text-slate-500 dark:text-slate-400">{timeFormat.format(at)}</span>
                    </td>
                    <td className={cellClass}>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{r.actorName}</span>
                      {VIA[r.via] && <span className="block text-slate-500 dark:text-slate-400">{VIA[r.via]}</span>}
                    </td>
                    <td className={`${cellClass} font-medium text-slate-900 dark:text-slate-100`}>
                      {activityLabel(r.action)}
                    </td>
                    <td className={cellClass}>{r.personName ?? "–"}</td>
                    <td className={`${cellClass} max-w-md break-words`}>
                      {r.shift}
                      {r.details && <span className="block whitespace-pre-line">{r.details}</span>}
                      {!r.shift && !r.details && "–"}
                    </td>
                    {events && (
                      <td className={cellClass}>
                        {r.eventId ? (
                          <Link href={`/events/${r.eventId}`} className="underline">
                            {r.eventName}
                          </Link>
                        ) : (
                          (r.eventName ?? "–")
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="btn-secondary mt-4">
          {loadingMore ? "Lädt…" : "Ältere Einträge laden"}
        </button>
      )}
    </div>
  );
}
