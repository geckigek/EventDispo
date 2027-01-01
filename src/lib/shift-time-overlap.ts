/** Schichtzeiten als „HH:MM“; gleicher Kalendertag (Event-Tag). */

export function parseTimeToMinutes(time: string): number {
  const m = String(time).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return 0;
  const h = Math.min(23, parseInt(m[1], 10));
  const min = Math.min(59, parseInt(m[2], 10));
  return h * 60 + min;
}

/** Halboffenes Intervall [start, end) in Minuten; end null = bis Tagesende. */
export function shiftToHalfOpenMinutes(
  startTime: string,
  endTime: string | null | undefined,
): { start: number; end: number } {
  const start = parseTimeToMinutes(startTime);
  let end =
    endTime != null && String(endTime).trim() !== ""
      ? parseTimeToMinutes(String(endTime))
      : 24 * 60;
  if (end <= start) end = 24 * 60;
  return { start, end };
}

export function halfOpenIntervalsOverlap(
  a: { start: number; end: number },
  b: { start: number; end: number },
): boolean {
  return a.start < b.end && b.start < a.end;
}

export function shiftTimesOverlap(
  startA: string,
  endA: string | null | undefined,
  startB: string,
  endB: string | null | undefined,
): boolean {
  return halfOpenIntervalsOverlap(
    shiftToHalfOpenMinutes(startA, endA),
    shiftToHalfOpenMinutes(startB, endB),
  );
}

/** Zuweisungen, die die Person zeitlich „belegen“ (nicht abgelehnt/ersetzt). */
export function assignmentReservesShiftTime(status: string): boolean {
  return status !== "DECLINED" && status !== "SUPERSEDED";
}
