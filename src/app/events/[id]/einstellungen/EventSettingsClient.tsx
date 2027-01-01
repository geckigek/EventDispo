"use client";

import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useCallback, useState } from "react";
import { DayDispositionKind, type ReplacementMode } from "@prisma/client";
import type { DayRow, EventPayload } from "../types";
import { AddDayForm } from "./AddDayForm";
import { EventStructure } from "./EventStructure";
import { ReplacementSettings } from "./ReplacementSettings";

const KIND_OPTIONS: { value: DayDispositionKind; label: string }[] = [
  { value: "NO_DISPO", label: "Keine Dispo (Feiertag)" },
  { value: "SETUP", label: "Aufbau" },
  { value: "TEARDOWN", label: "Abbau" },
  { value: "EVENT", label: "Veranstaltung" },
  { value: "SETUP_AND_EVENT", label: "Aufbau + Veranstaltung" },
  { value: "TEARDOWN_AND_EVENT", label: "Abbau + Veranstaltung" },
  { value: "CUSTOM", label: "Individuell (Hinweis nutzen)" },
];

type TabId = "tage" | "struktur" | "absagen";

export default function EventSettingsClient({
  event,
  canWrite,
  canSaveTemplate,
  replacementMode,
  smtpReady,
}: {
  event: EventPayload;
  canWrite: boolean;
  canSaveTemplate: boolean;
  replacementMode: ReplacementMode;
  smtpReady: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("tage");
  const [days, setDays] = useState(event.days);
  const [savedReplacement, setSavedReplacement] = useState(replacementMode);
  const [msg, setMsg] = useState<string | null>(null);
  const [structureDirty, setStructureDirty] = useState(false);

  const patchDays = useCallback(
    async (next: DayRow[]) => {
      if (!canWrite) return;
      const r = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          days: next.map((d) => ({
            dayId: d.id,
            kind: d.kind,
            note: d.note,
            showDispositionGrid: d.showDispositionGrid,
            setupSignupEnabled: d.setupSignupEnabled,
            teardownSignupEnabled: d.teardownSignupEnabled,
          })),
        }),
      });
      if (!r.ok) {
        setMsg("Tage konnten nicht gespeichert werden.");
        return;
      }
      setMsg("Tage gespeichert.");
      router.refresh();
    },
    [canWrite, event.id, router],
  );

  function updateDay(id: string, patch: Partial<DayRow>) {
    setDays((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  function setKindForDay(dayId: string, kind: DayDispositionKind) {
    setDays((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        const next: DayRow = { ...d, kind };
        if (kind === DayDispositionKind.NO_DISPO) {
          next.showDispositionGrid = false;
          next.setupSignupEnabled = false;
          next.teardownSignupEnabled = false;
        } else if (kind === DayDispositionKind.SETUP || kind === DayDispositionKind.SETUP_AND_EVENT) {
          next.setupSignupEnabled = true;
          next.teardownSignupEnabled = false;
        } else if (kind === DayDispositionKind.TEARDOWN || kind === DayDispositionKind.TEARDOWN_AND_EVENT) {
          next.teardownSignupEnabled = true;
          next.setupSignupEnabled = false;
        }
        return next;
      }),
    );
  }

  function switchTab(next: TabId) {
    if (next === tab) return;
    if (structureDirty && !window.confirm("Die Struktur ist noch nicht gespeichert. Änderungen verwerfen?")) return;
    setStructureDirty(false);
    setMsg(null);
    setTab(next);
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: "tage", label: "Tage & Modi" },
    { id: "struktur", label: "Struktur" },
    { id: "absagen", label: "Absagen" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Einstellungen</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tage, Struktur (Bereiche, Stationen, Schichten) und Umgang mit Absagen bei dieser Veranstaltung.
        </p>
      </div>

      {msg && (
        <p
          className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100"
          role="status"
        >
          {msg}
        </p>
      )}

      {tabs.length > 1 && (
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                tab === t.id
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === "tage" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Tage &amp; Modi</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pro Tag: Art des Tages, Dispo-Raster, Auf-/Abbau-Anmeldung. Anschließend „Tage speichern“.
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Bei <strong>Aufbau</strong> (inkl. „+ Veranstaltung“) wird nur <strong>Aufbau-Anmeldung</strong> aktiviert,
            Abbau-Anmeldung aus; bei <strong>Abbau</strong> (inkl. „+ Veranstaltung“) umgekehrt. Beim Speichern wird bei
            Bedarf der passende Bereich „Allgemeiner Aufbau“ oder „Allgemeiner Abbau“ angelegt – Spezialbereiche in der
            Disposition sind weiterhin möglich.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-600 dark:text-slate-400">
                  <th className="py-2 pr-4">Datum</th>
                  <th className="py-2 pr-4">Art</th>
                  <th className="py-2 pr-4">Dispo-Raster</th>
                  <th className="py-2 pr-4">Aufbau-Anmeldung</th>
                  <th className="py-2 pr-4">Abbau-Anmeldung</th>
                  <th className="py-2">Hinweis</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const noDispo = d.kind === DayDispositionKind.NO_DISPO;
                  return (
                    <tr
                      key={d.id}
                      className={`border-b border-slate-100 dark:border-slate-700 ${noDispo ? "bg-slate-50/90 text-slate-500 dark:bg-slate-900/40 dark:text-slate-400" : ""}`}
                    >
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {format(new Date(d.date), "EEE d.M.", { locale: de })}
                      </td>
                      <td className="py-2 pr-4">
                        <select
                          disabled={!canWrite}
                          value={d.kind}
                          onChange={(e) => setKindForDay(d.id, e.target.value as DayDispositionKind)}
                          className="max-w-[12rem] rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:max-w-none sm:text-sm dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {KIND_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-4">
                        <input
                          type="checkbox"
                          disabled={!canWrite || noDispo}
                          checked={d.showDispositionGrid}
                          onChange={(e) => updateDay(d.id, { showDispositionGrid: e.target.checked })}
                        />
                      </td>
                      <td className="py-2 pr-4">
                        <input
                          type="checkbox"
                          disabled={!canWrite || noDispo}
                          checked={d.setupSignupEnabled}
                          onChange={(e) => updateDay(d.id, { setupSignupEnabled: e.target.checked })}
                        />
                      </td>
                      <td className="py-2 pr-4">
                        <input
                          type="checkbox"
                          disabled={!canWrite || noDispo}
                          checked={d.teardownSignupEnabled}
                          onChange={(e) => updateDay(d.id, { teardownSignupEnabled: e.target.checked })}
                        />
                      </td>
                      <td className="py-2">
                        <input
                          disabled={!canWrite}
                          value={d.note ?? ""}
                          onChange={(e) => updateDay(d.id, { note: e.target.value || null })}
                          className="w-full min-w-[8rem] rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100"
                          placeholder="z. B. JBO nicht verfügbar …"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => patchDays(days)}
              className="mt-4 rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0047d6]"
            >
              Tage speichern
            </button>
          )}
          {canWrite && days.length > 0 && (
            <AddDayForm
              eventId={event.id}
              first={days[0].date.slice(0, 10)}
              last={days[days.length - 1].date.slice(0, 10)}
              onAdded={(next, message) => {
                // Noch nicht gespeicherte Änderungen an den übrigen Tagen behalten.
                setDays((prev) => next.map((d) => prev.find((p) => p.id === d.id) ?? d));
                setMsg(message);
                router.refresh();
              }}
            />
          )}
        </section>
      )}

      {tab === "struktur" && (
        <EventStructure
          eventId={event.id}
          eventName={event.name}
          canSaveTemplate={canSaveTemplate}
          onDirtyChange={setStructureDirty}
        />
      )}

      {tab === "absagen" && (
        <ReplacementSettings
          eventId={event.id}
          saved={savedReplacement}
          onSaved={setSavedReplacement}
          smtpReady={smtpReady}
          canWrite={canWrite}
        />
      )}
    </div>
  );
}
