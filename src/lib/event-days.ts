/** Aufbau- und Abbautage nachträglich anhängen. Gemeinsam für Einstellungen und API; Tage sind ISO-Daten (JJJJ-MM-TT). */

export type ExtraDayKind = "SETUP" | "TEARDOWN";

/** So weit darf ein neuer Tag vom ersten bzw. letzten Tag entfernt sein. */
const MAX_DISTANCE = 14;

export function shiftIsoDay(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Erlaubter Zeitraum: Aufbau vor dem ersten, Abbau nach dem letzten Tag. `suggested` schließt direkt an. */
export function extraDayRange(kind: ExtraDayKind, first: string, last: string) {
  return kind === "SETUP"
    ? { min: shiftIsoDay(first, -MAX_DISTANCE), max: shiftIsoDay(first, -1), suggested: shiftIsoDay(first, -1) }
    : { min: shiftIsoDay(last, 1), max: shiftIsoDay(last, MAX_DISTANCE), suggested: shiftIsoDay(last, 1) };
}

/** Tage zwischen dem neuen Tag und der Veranstaltung. Sie werden ohne Dispo angelegt, damit keine Lücke entsteht. */
export function gapDays(kind: ExtraDayKind, date: string, first: string, last: string): string[] {
  const [from, to] = kind === "SETUP" ? [shiftIsoDay(date, 1), first] : [shiftIsoDay(last, 1), date];
  const gap: string[] = [];
  for (let d = from; d < to; d = shiftIsoDay(d, 1)) gap.push(d);
  return gap;
}
