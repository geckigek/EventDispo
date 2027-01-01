"use client";

import { DayDispositionKind } from "@prisma/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SchichtplanReadOnlyGrid, type ReadOnlyDayPayload } from "@/components/SchichtplanReadOnlyGrid";

type DayTab = { id: string; dateIso: string; kind: DayDispositionKind };

type ApiOk = {
  ok: true;
  eventName: string;
  days: DayTab[];
  activeEventDayId: string | null;
  day: ReadOnlyDayPayload | null;
  noDispo: boolean;
};

export default function PublicSchichtplanClient({ token }: { token: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dayParam = searchParams.get("day");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<ApiOk | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const u = new URL(`/api/public/schichtplan/${encodeURIComponent(token)}`, window.location.origin);
      if (dayParam) u.searchParams.set("eventDayId", dayParam);
      const r = await fetch(u.toString());
      const json = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(typeof json.error === "string" ? json.error : "Laden fehlgeschlagen.");
        setData(null);
        return;
      }
      if (!json.ok) {
        setErr("Ungültige Antwort.");
        setData(null);
        return;
      }
      setData(json as ApiOk);
    } finally {
      setLoading(false);
    }
  }, [token, dayParam]);

  useEffect(() => {
    void load();
  }, [load]);

  const dispoDayIds = useMemo(
    () => new Set(data?.days.filter((d) => d.kind !== DayDispositionKind.NO_DISPO).map((d) => d.id) ?? []),
    [data?.days],
  );

  useEffect(() => {
    if (!data || dayParam) return;
    if (data.activeEventDayId && dispoDayIds.has(data.activeEventDayId)) {
      router.replace(`/p/schichtplan/${encodeURIComponent(token)}?day=${encodeURIComponent(data.activeEventDayId)}`, {
        scroll: false,
      });
    }
  }, [data, dayParam, token, router, dispoDayIds]);

  function selectDay(dayId: string) {
    router.replace(`/p/schichtplan/${encodeURIComponent(token)}?day=${encodeURIComponent(dayId)}`, {
      scroll: false,
    });
  }

  const dayButtonBase =
    "inline-block rounded-lg border px-3 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue";
  const dayButtonIdle =
    "border-slate-300 bg-white text-slate-800 hover:border-brand-blue dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-500";
  const dayButtonActive =
    "border-brand-blue bg-brand-blue/10 text-brand-blue ring-2 ring-brand-blue/30 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200 dark:ring-sky-500/40";
  const dayButtonNoDispo =
    "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-75 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-500";

  const openDayId = dayParam && dispoDayIds.has(dayParam) ? dayParam : data?.activeEventDayId ?? null;

  const gridInSync = !!data && !!openDayId && data.activeEventDayId === openDayId && !loading;

  if (loading && !data) {
    return (
      <div className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">Schichtplan wird geladen…</div>
    );
  }

  if (err || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
        {err ?? "Schichtplan nicht verfügbar."}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Schichtplan</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{data.eventName}</p>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-500">
          Nur zur Ansicht – Zuweisungen sind hier nicht änderbar.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Tage</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {data.days.map((d) => {
            const noDispo = d.kind === DayDispositionKind.NO_DISPO;
            const active = openDayId === d.id;
            return (
              <li key={d.id}>
                {noDispo ? (
                  <span
                    role="note"
                    title="Keine Disposition"
                    className={`${dayButtonBase} ${dayButtonNoDispo}`}
                  >
                    {format(new Date(d.dateIso), "EEE d.M.yyyy", { locale: de })}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => selectDay(d.id)}
                    className={`${dayButtonBase} ${active ? dayButtonActive : dayButtonIdle}`}
                  >
                    {format(new Date(d.dateIso), "EEE d.M.yyyy", { locale: de })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {openDayId && (
          <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-600">
            {loading && !gridInSync ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">Lade Tag…</p>
            ) : gridInSync && data.noDispo ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Für diesen Tag ist keine Disposition vorgesehen.
              </p>
            ) : gridInSync && data.day ? (
              <SchichtplanReadOnlyGrid day={data.day} />
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
