"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { inputClass, mutedText } from "@/components/structure/styles";
import type { ProposalInfo } from "@/lib/plan-proposal";
import type { PlanSuggestion, SuggestedShift } from "@/lib/plan-suggest";
import { shiftDisplayLabel, shiftTimeRange } from "@/lib/shift-display";
import { shiftTimesOverlap } from "@/lib/shift-time-overlap";

function gapText(shift: SuggestedShift): string {
  const unknown =
    shift.ageUnknown === 0
      ? ""
      : ` Bei ${shift.ageUnknown === 1 ? "einer Person" : `${shift.ageUnknown} Personen`} ist das Alter nicht bekannt, du kannst es unter „Helfer“ eintragen.`;
  return (
    (shift.candidates.length > 0
      ? "Alle passenden Personen haben zu dieser Zeit schon eine Schicht oder Anfrage."
      : "Niemand passt auf diese Schicht.") + unknown
  );
}

/** Zeigt den Vorschlag für die freien Plätze. Die Planung ändert ihn nach Bedarf und gibt ihn frei. */
export function PlanSuggestionDialog({
  eventId,
  eventDayId,
  areaId,
  fromProposal = false,
  onClose,
  onSaved,
}: {
  eventId: string;
  eventDayId: string;
  areaId: string | null;
  /** Den abgelegten Vorschlag einer KI prüfen, statt einen zu berechnen */
  fromProposal?: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [plan, setPlan] = useState<(PlanSuggestion & { proposal?: ProposalInfo }) | null>(null);
  /** Gewählte Person je Platz; leer = Platz bleibt frei */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const query = new URLSearchParams({
        eventDayId,
        ...(areaId ? { areaId } : {}),
        ...(fromProposal ? { proposal: "1" } : {}),
      });
      const r = await fetch(`/api/events/${eventId}/plan-suggestion?${query}`).catch(() => null);
      const data = await r?.json().catch(() => null);
      if (cancelled) return;
      if (!r?.ok || !data) {
        setError(data?.error ?? "Der Vorschlag konnte nicht geladen werden.");
        return;
      }
      const { shifts } = data as PlanSuggestion;
      setChosen(Object.fromEntries(shifts.flatMap((s) => s.slots.map((slot) => [slot.id, slot.volunteerId ?? ""]))));
      setPlan(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId, eventDayId, areaId, fromProposal]);

  const assignments = Object.entries(chosen).flatMap(([slotId, volunteerId]) =>
    volunteerId ? [{ slotId, volunteerId }] : [],
  );
  const total = Object.keys(chosen).length;
  const proposal = plan?.proposal;
  const outdated = proposal
    ? proposal.count - plan.shifts.flatMap((s) => s.slots).filter((slot) => slot.volunteerId).length
    : 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/events/${eventId}/plan-suggestion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventDayId, assignments, proposalId: proposal?.id }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) {
      setBusy(false);
      setError(data?.error ?? "Speichern fehlgeschlagen.");
      return;
    }
    const { saved, skipped } = data as { saved: number; skipped: number };
    onSaved(
      [
        saved === 1 ? "1 Platz ist besetzt." : `${saved} Plätze sind besetzt.`,
        saved > 0 ? "Es wurde noch niemand angefragt. Das machst du mit „Alle Anfragen verschicken“ oder einzeln am Platz." : "",
        skipped > 0
          ? `${skipped === 1 ? "1 Einteilung wurde" : `${skipped} Einteilungen wurden`} ausgelassen, weil sich der Plan inzwischen geändert hat.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }

  /** Hat die Person im Vorschlag zur selben Zeit schon einen anderen Platz? */
  function isTaken(volunteerId: string, slotId: string, shift: SuggestedShift): boolean {
    return !!plan?.shifts.some(
      (s) =>
        shiftTimesOverlap(s.startTime, s.endTime, shift.startTime, shift.endTime) &&
        s.slots.some((slot) => slot.id !== slotId && chosen[slot.id] === volunteerId),
    );
  }

  return (
    <Modal title={fromProposal ? "Vorschlag der KI prüfen" : "Plan vorschlagen"} onClose={onClose} wide>
      {!plan && !error && <p className={mutedText}>Vorschlag wird erstellt…</p>}
      {plan && total === 0 && (
        <p>
          Hier gibt es keine freien Plätze zu verteilen. Plätze mit offener Anfrage und der allgemeine Auf- und Abbau
          sind ausgenommen.
        </p>
      )}
      {proposal && (
        <div className="space-y-2 bg-slate-100 px-4 py-3 dark:bg-slate-700">
          <p className="break-words">
            Abgelegt von <strong>{proposal.source}</strong>
            {proposal.note && <>: „{proposal.note}“</>}
          </p>
          {outdated > 0 && (
            <p className="text-amber-800 dark:text-amber-300">
              {outdated === 1 ? "1 Einteilung passt" : `${outdated} Einteilungen passen`} nicht mehr zum aktuellen Plan
              und {outdated === 1 ? "fehlt" : "fehlen"} hier.
            </p>
          )}
        </div>
      )}
      <form onSubmit={save} className="space-y-4">
        {plan && total > 0 && (
          <>
            <p>
              Prüfe die Vorschläge und ändere sie nach Bedarf. Beim Übernehmen geht noch keine E-Mail raus.
            </p>
            <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-700 dark:border-slate-700">
              {plan.shifts.map((shift) => {
                const name = [shift.area, shift.task, shiftDisplayLabel(shift.label)].filter(Boolean).join(" · ");
                return (
                  <li key={shift.id} className="grid gap-3 py-4 sm:grid-cols-2">
                    <div className="min-w-0 break-words">
                      <h3 className="font-semibold">{shiftTimeRange(shift)}</h3>
                      <p className={mutedText}>{name}</p>
                    </div>
                    <div className="min-w-0 space-y-3">
                      {shift.slots.map((slot, i) => {
                        const id = chosen[slot.id];
                        const shiftCount = id
                          ? plan.people[id].shifts + assignments.filter((a) => a.volunteerId === id).length
                          : 0;
                        const hints = shift.candidates.find((c) => c.id === id)?.hints ?? [];
                        return (
                          <div key={slot.id}>
                            <select
                              className={inputClass}
                              aria-label={`${name}, ${shiftTimeRange(shift)}, Platz ${i + 1}`}
                              value={id}
                              onChange={(e) => setChosen((prev) => ({ ...prev, [slot.id]: e.target.value }))}
                            >
                              <option value="">Platz frei lassen</option>
                              {shift.candidates.map((c) => {
                                const taken = c.busy || isTaken(c.id, slot.id, shift);
                                // Die Hinweise zur gewählten Person stehen unter dem Feld.
                                const notes = taken
                                  ? ["zu dieser Zeit verplant"]
                                  : c.id === id
                                    ? []
                                    : c.hints.map((h) => h.text);
                                return (
                                  <option key={c.id} value={c.id} disabled={taken}>
                                    {plan.people[c.id].name}
                                    {notes.length > 0 && ` (${notes.join(", ")})`}
                                  </option>
                                );
                              })}
                            </select>
                            {(hints.length > 0 || shiftCount > 1) && (
                              <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-medium">
                                {hints.map((h) => (
                                  <span
                                    key={h.text}
                                    className={
                                      h.tone === "good"
                                        ? "text-emerald-700 dark:text-emerald-300"
                                        : "text-amber-800 dark:text-amber-300"
                                    }
                                  >
                                    {h.text}
                                  </span>
                                ))}
                                {shiftCount > 1 && (
                                  <span className="text-slate-600 dark:text-slate-400">
                                    {shiftCount} Schichten bei dieser Veranstaltung
                                  </span>
                                )}
                              </p>
                            )}
                            {!slot.volunteerId && !id && !proposal && (
                              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{gapText(shift)}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 bg-white px-6 py-4 dark:bg-slate-800">
          {total > 0 && (
            <span className={`mr-auto ${mutedText}`}>
              {assignments.length} von {total} freien Plätzen besetzt
            </span>
          )}
          <button type="button" className="btn-secondary h-10" onClick={onClose}>
            {plan && total === 0 ? "Schließen" : "Abbrechen"}
          </button>
          {total > 0 && (
            <button type="submit" className="btn-primary h-10" disabled={busy || assignments.length === 0}>
              {busy ? "Wird gespeichert…" : "In den Plan übernehmen"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
