import { shiftToHalfOpenMinutes } from "@/lib/shift-time-overlap";

export type TimeWindow = { fromTime: string | null; toTime: string | null };

/** „ganztägig“, „ab 14:00“, „bis 18:00“ oder „14:00–18:00“ */
export function windowLabel({ fromTime, toTime }: TimeWindow): string {
  if (fromTime && toTime) return `${fromTime}–${toTime}`;
  if (fromTime) return `ab ${fromTime}`;
  return toTime ? `bis ${toTime}` : "ganztägig";
}

/** Liegt die Schicht ganz in der angegebenen Zeit? Zeiten über Mitternacht zählen bis Tagesende. */
export function windowCoversShift(w: TimeWindow, shift: { startTime: string; endTime: string | null }): boolean {
  const window = shiftToHalfOpenMinutes(w.fromTime ?? "00:00", w.toTime);
  const s = shiftToHalfOpenMinutes(shift.startTime, shift.endTime);
  return window.start <= s.start && s.end <= window.end;
}
