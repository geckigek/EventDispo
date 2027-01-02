"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DayDispositionKind } from "@prisma/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { sendWithAgeConfirm } from "@/lib/age-confirm";
import { DispoBoard, type SelectedShift } from "@/components/DispoBoard";
import { refreshNotifications } from "@/components/Notifications";
import type { EventPayload, PendingSu } from "../types";

type GeneralSignupBlock = {
  dayId: string;
  dateIso: string;
  kind: string;
  sections: { title: string; missingArea: boolean; entries: { volunteerName: string; email: string; status: string; detail: string }[] }[];
};

function assignmentStatusDe(status: string): string {
  const m: Record<string, string> = {
    CONFIRMED: "Bestätigt",
    RESERVED_SELF: "Selbstanmeldung (wartet auf Freigabe)",
    DRAFT: "Entwurf",
    PROPOSED_CHOICE: "Vorschlag (Auswahl)",
    PROPOSED_COMPETING: "Vorschlag (Konkurrenz)",
    DECLINED: "Abgelehnt",
    SUPERSEDED: "Ersetzt",
  };
  return m[status] ?? status;
}

export default function EventSchichtplanClient({
  event,
  canPlan,
  canWrite,
  myVolunteerId,
  allowSelfSignup,
  pendingSelfSignups,
  signupHint,
  generalSignupBlocks,
}: {
  event: EventPayload;
  canPlan: boolean;
  canWrite: boolean;
  myVolunteerId: string | null;
  allowSelfSignup: boolean;
  pendingSelfSignups: PendingSu[];
  /** Warum Helfer hier gerade nichts anfragen können */
  signupHint: string | null;
  generalSignupBlocks: GeneralSignupBlock[];
}) {
  const router = useRouter();
  const [signupMsg, setSignupMsg] = useState<string | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(() => event.days[0]?.id ?? null);
  const [areaTabs, setAreaTabs] = useState<{ id: string; name: string }[]>([]);
  const [areaFilterId, setAreaFilterId] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    const ids = new Set(event.days.map((d) => d.id));
    setSelectedDayId((prev) => (prev && ids.has(prev) ? prev : (event.days[0]?.id ?? null)));
  }, [event.days]);

  const [selection, setSelection] = useState<SelectedShift[]>([]);
  const [busy, setBusy] = useState(false);
  /** Erhöhen lädt das Raster neu */
  const [boardVersion, setBoardVersion] = useState(0);

  const pendingByVolunteer = Object.values(
    pendingSelfSignups.reduce<Record<string, PendingSu[]>>((groups, r) => {
      (groups[r.volunteerId] ??= []).push(r);
      return groups;
    }, {}),
  );

  const requestIdBySlot = Object.fromEntries(pendingSelfSignups.map((r) => [r.shiftSlotId, r.id]));

  function toggleShift(shift: SelectedShift) {
    setSelection((prev) =>
      prev.some((s) => s.slotId === shift.slotId) ? prev.filter((s) => s.slotId !== shift.slotId) : [...prev, shift],
    );
  }

  async function sendSignups(method: "POST" | "PATCH", body: object): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setSignupMsg(null);
    try {
      const { ok, data } = await sendWithAgeConfirm(`/api/events/${event.id}/self-signups`, method, body);
      if (data.cancelled) return null;
      if (!ok) setSignupMsg(String(data.error ?? "Aktion fehlgeschlagen."));
      setBoardVersion((v) => v + 1);
      router.refresh();
      refreshNotifications();
      return ok ? data : null;
    } catch {
      setSignupMsg("Server nicht erreichbar. Bitte versuche es erneut.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function requestSelection() {
    const data = await sendSignups("POST", { shiftSlotIds: selection.map((s) => s.slotId) });
    if (!data) return;
    setSelection([]);
    setSignupMsg("Deine Anfrage ist bei der Planung. Du bekommst eine E-Mail, sobald darüber entschieden ist.");
  }

  async function decide(requestIds: string[], approve: boolean) {
    const data = await sendSignups("PATCH", { requestIds, approve });
    if (!data) return;
    setSignupMsg(
      [
        approve ? "Zugesagt." : "Abgelehnt.",
        data.mailFailed
          ? "Die E-Mail konnte aber nicht gesendet werden. Bitte gib der Person selbst Bescheid."
          : "Die Person bekommt eine E-Mail.",
        Number(data.outdated) > 0 ? "Einzelne Plätze waren inzwischen anders vergeben." : "",
      ].join(" "),
    );
  }

  const selectedDay = event.days.find((d) => d.id === selectedDayId);
  const selectedNoDispo = selectedDay?.kind === DayDispositionKind.NO_DISPO;

  /** Nur bei Tag- / Dispo-Art-Wechsel neu laden – nicht bei jedem Re-Render (event.days oft neue Referenz). */
  useEffect(() => {
    if (!selectedDayId || selectedNoDispo) {
      setAreaTabs([]);
      setAreaFilterId(null);
      return;
    }
    setAreaTabs([]);
    setAreaFilterId(null);
    let cancelled = false;
    (async () => {
      const r = await fetch(
        `/api/events/${event.id}/dispo?eventDayId=${encodeURIComponent(selectedDayId)}`,
        { credentials: "include" },
      );
      if (!r.ok || cancelled) return;
      const data = (await r.json()) as {
        day?: { areas?: { id: string; name: string }[] };
      };
      if (cancelled) return;
      const raw = data.day?.areas ?? [];
      setAreaTabs(raw.map((a) => ({ id: a.id, name: a.name })));
      setAreaFilterId(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [event.id, selectedDayId, selectedNoDispo]);

  const dayTabCls =
    "rounded-lg border px-3 py-1.5 text-sm font-medium shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue dark:focus-visible:ring-sky-500";
  const dayTabInactive =
    "border-slate-300 bg-white text-slate-800 hover:border-brand-blue dark:border-slate-500 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-500";
  const dayTabActive =
    "border-brand-blue bg-brand-blue/10 text-brand-blue dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200";
  const dayTabInactiveNoDispo =
    "cursor-default border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-900/80 dark:text-slate-500";
  const dayTabActiveNoDispo =
    "border-slate-400 bg-slate-100 text-slate-500 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-400";

  const areaTabCls =
    "rounded-lg border px-3 py-1.5 text-sm font-medium shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue dark:focus-visible:ring-sky-500";
  const areaTabInactive =
    "border-slate-300 bg-white text-slate-800 hover:border-brand-blue dark:border-slate-500 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-500";
  const areaTabActive =
    "border-brand-blue bg-brand-blue/10 text-brand-blue dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200";

  async function downloadDispositionPdf() {
    if (!selectedDayId || selectedNoDispo) return;
    setPdfLoading(true);
    try {
      const u = new URL(`/api/events/${event.id}/dispo/pdf`, window.location.origin);
      u.searchParams.set("eventDayId", selectedDayId);
      if (areaFilterId) u.searchParams.set("areaId", areaFilterId);
      const r = await fetch(u.toString(), { credentials: "include" });
      if (!r.ok) {
        const raw = await r.text();
        let err = "PDF konnte nicht erzeugt werden.";
        try {
          const j = JSON.parse(raw) as { error?: string };
          if (typeof j.error === "string") err = j.error;
        } catch {
          if (raw.trim().length > 0 && raw.length < 400) err = raw.trim();
        }
        setSignupMsg(err);
        return;
      }
      const blob = await r.blob();
      const cd = r.headers.get("Content-Disposition");
      let filename = "Schichtplan.pdf";
      const m = cd?.match(/filename="([^"]+)"/);
      if (m?.[1]) filename = m[1];
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(href);
      setSignupMsg(null);
    } catch {
      setSignupMsg("PDF-Download fehlgeschlagen.");
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {signupMsg && (
        <p
          className="sticky top-16 z-20 rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 text-sm dark:border-slate-600 lg:top-4 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
          role="status"
        >
          {signupMsg}
        </p>
      )}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Schichtplan</h1>
        {event.location && (
          <p className="mt-1 break-words text-sm text-slate-700 dark:text-slate-300">Ort: {event.location}</p>
        )}
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {canPlan
            ? "Tag wählen und bei Bedarf nach Bereich filtern. Zum Zuweisen einen Platz anklicken und die Person suchen."
            : allowSelfSignup
              ? "Wähle freie Schichten aus, auch an mehreren Tagen, und frage sie gemeinsam an."
              : "Tag wählen und bei Bedarf nach Bereich filtern."}
        </p>
        {signupHint && (
          <p className="mt-4 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            {signupHint}
          </p>
        )}
      </div>

      {canPlan && pendingByVolunteer.length > 0 && (
        <section className="panel">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Offene Schichtanfragen</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Helfer möchten diese Schichten übernehmen. Nach deiner Entscheidung bekommen sie eine E-Mail.
          </p>
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-700">
            {pendingByVolunteer.map((requests) => {
              const ids = requests.map((r) => r.id);
              return (
                <li key={requests[0].volunteerId} className="py-4 text-sm first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {requests[0].volunteerName}
                      </span>{" "}
                      <span className="text-slate-500 dark:text-slate-400">{requests[0].volunteerEmail}</span>
                    </div>
                    {requests.length > 1 && (
                      <div className="flex gap-2">
                        <button type="button" disabled={busy} onClick={() => decide(ids, true)} className="btn-primary">
                          Alle {ids.length} zusagen
                        </button>
                        <button type="button" disabled={busy} onClick={() => decide(ids, false)} className="btn-secondary">
                          Alle ablehnen
                        </button>
                      </div>
                    )}
                  </div>
                  <ul className="mt-2 space-y-2">
                    {requests.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-slate-700 dark:text-slate-300">{r.summary}</span>
                        <span className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide([r.id], true)}
                            className={requests.length > 1 ? "btn-secondary" : "btn-primary"}
                          >
                            Zusagen
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decide([r.id], false)}
                            className="btn-secondary"
                          >
                            Ablehnen
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tage</h2>
        <div
          className="mt-2 flex flex-wrap gap-2"
          role="tablist"
          aria-label="Veranstaltungstage"
        >
          {event.days.map((d) => {
            const isSelected = d.id === selectedDayId;
            const noDispo = d.kind === DayDispositionKind.NO_DISPO;
            const tabStyle = noDispo
              ? isSelected
                ? dayTabActiveNoDispo
                : dayTabInactiveNoDispo
              : isSelected
                ? dayTabActive
                : dayTabInactive;
            return (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                id={`day-tab-${d.id}`}
                aria-controls={`day-panel-${d.id}`}
                onClick={() => setSelectedDayId(d.id)}
                className={`${dayTabCls} ${tabStyle}`}
              >
                {format(new Date(d.date), "EEE d.M.yyyy", { locale: de })}
              </button>
            );
          })}
        </div>

        {selectedDayId && !selectedNoDispo && areaTabs.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Bereiche</h2>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="tablist"
              aria-label="Disposition-Bereiche für den gewählten Tag"
            >
              <button
                type="button"
                role="tab"
                aria-selected={areaFilterId === null}
                onClick={() => setAreaFilterId(null)}
                className={`${areaTabCls} ${areaFilterId === null ? areaTabActive : areaTabInactive}`}
              >
                Alle Bereiche
              </button>
              {areaTabs.map((a) => {
                const on = areaFilterId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setAreaFilterId(a.id)}
                    className={`${areaTabCls} ${on ? areaTabActive : areaTabInactive}`}
                  >
                    {a.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedDayId && selectedDay && (
          <div
            id={`day-panel-${selectedDayId}`}
            role="tabpanel"
            aria-labelledby={`day-tab-${selectedDayId}`}
            className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-600"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <h3
                className={`text-base font-semibold ${selectedNoDispo ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"}`}
              >
                Disposition · {format(new Date(selectedDay.date), "EEEE, d. MMMM yyyy", { locale: de })}
              </h3>
              {!selectedNoDispo && (
                <button
                  type="button"
                  onClick={() => void downloadDispositionPdf()}
                  disabled={pdfLoading}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:border-brand-blue hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-slate-800"
                >
                  {pdfLoading ? "PDF wird erzeugt…" : "PDF (Tag & Bereich)"}
                </button>
              )}
            </div>
            {!selectedNoDispo && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Das PDF enthält den gewählten Tag{areaFilterId ? " und nur den aktuell gefilterten Bereich" : " mit allen Bereichen"}.
              </p>
            )}
            {selectedNoDispo ? (
              <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-900/50 dark:text-slate-400">
                Für diesen Tag ist <strong className="font-medium text-slate-700 dark:text-slate-300">Keine Dispo</strong>{" "}
                eingestellt (z. B. Feiertag). Es gibt keine Schichtplanung und kein Dispositionsraster für diesen Tag.
              </p>
            ) : (
              <div className="mt-4">
                <DispoBoard
                  key={selectedDayId}
                  reloadKey={boardVersion}
                  requestIdBySlot={requestIdBySlot}
                  onDecide={(requestId, approve) => decide([requestId], approve)}
                  deciding={busy}
                  eventId={event.id}
                  eventDayId={selectedDayId}
                  canWrite={canWrite}
                  allowSelfSignup={allowSelfSignup}
                  myVolunteerId={myVolunteerId}
                  areaIdFilter={areaFilterId}
                  selectedShifts={selection}
                  onToggleShift={toggleShift}
                  onChanged={() => {
                    router.refresh();
                    refreshNotifications();
                  }}
                />
              </div>
            )}
          </div>
        )}
      </section>

      {generalSignupBlocks.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Allgemeiner Aufbau &amp; Abbau</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Registrierte Personen auf den Standard-Bereichen „Allgemeiner Aufbau“ / „Allgemeiner Abbau“ (inkl.
            ausstehender Selbstanmeldungen). Spezialstationen stehen separat in der Disposition.
          </p>
          <div className="mt-6 space-y-8">
            {generalSignupBlocks.map((block) => (
              <div
                key={block.dayId}
                className="border-t border-slate-100 pt-6 first:border-t-0 first:pt-0 dark:border-slate-600"
              >
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {format(new Date(block.dateIso), "EEEE, d. MMMM yyyy", { locale: de })}
                </h3>
                {block.sections.map((sec) => (
                  <div key={sec.title} className="mt-4">
                    <h4 className="text-sm font-medium text-slate-800 dark:text-slate-200">{sec.title}</h4>
                    {sec.missingArea && (
                      <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
                        Der Standard-Bereich fehlt noch. Speichere die Tage unter Einstellungen erneut oder lege die
                        Struktur manuell an.
                      </p>
                    )}
                    {!sec.missingArea && sec.entries.length === 0 && (
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Noch keine Eintragungen.</p>
                    )}
                    {sec.entries.length > 0 && (
                      <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-600 dark:border-slate-600">
                        {sec.entries.map((e, i) => (
                          <li
                            key={`${e.email}-${e.detail}-${i}`}
                            className="bg-white px-3 py-2 text-sm dark:bg-slate-900/60"
                          >
                            <div className="font-medium text-slate-900 dark:text-slate-100">{e.volunteerName}</div>
                            <div className="text-slate-500 dark:text-slate-400">{e.email}</div>
                            <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                              {e.detail} ·{" "}
                              <span className="text-slate-500 dark:text-slate-400">{assignmentStatusDe(e.status)}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      {selection.length > 0 && (
        <section
          aria-label="Ausgewählte Schichten"
          className="sticky bottom-4 z-20 border border-slate-300 bg-white p-4 shadow-xl dark:border-slate-600 dark:bg-slate-800"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {selection.length === 1 ? "1 Schicht ausgewählt" : `${selection.length} Schichten ausgewählt`}
              </h2>
              <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-sm text-slate-600 dark:text-slate-400">
                {selection.map((s) => {
                  const day = event.days.find((d) => d.id === s.eventDayId);
                  return (
                    <li key={s.slotId}>
                      {day && `${format(new Date(day.date), "EEE d.M.", { locale: de })}, `}
                      {s.startTime}–{s.endTime || "Ende"} · {s.label}{" "}
                      <button
                        type="button"
                        onClick={() => toggleShift(s)}
                        className="font-medium text-slate-900 underline dark:text-slate-100"
                      >
                        Entfernen
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void requestSelection()}
              className="btn-primary h-11 shrink-0 px-6"
            >
              {busy ? "Wird gesendet…" : selection.length === 1 ? "Schicht anfragen" : "Schichten anfragen"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
