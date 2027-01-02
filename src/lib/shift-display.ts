import { assignmentReservesShiftTime } from "@/lib/shift-time-overlap";

export function shiftTimeRange(shift: { startTime: string; endTime: string | null }): string {
  return `${shift.startTime} – ${shift.endTime?.trim() || "Ende"}`;
}

/** Namen, die nur eine Uhrzeit sind („17:00 Uhr“), entfallen: maßgeblich sind die Zeiten der Schicht. */
export function shiftDisplayLabel(label: string): string | null {
  const l = label.trim();
  return !l || /^\d{1,2}(:\d{2})?(\s*Uhr)?$/i.test(l) ? null : l;
}

type CountSlot = { isClosed: boolean; taken?: boolean; assignment: { volunteer: unknown; status: string } | null };

/** Besetzte und verfügbare Plätze einer Schicht; geschlossene Plätze zählen nicht. */
export function shiftOccupancy(slots: CountSlot[]): { filled: number; total: number } {
  const open = slots.filter((s) => !s.isClosed);
  const filled = open.filter(
    (s) => s.taken || (s.assignment?.volunteer && assignmentReservesShiftTime(s.assignment.status)),
  );
  return { filled: filled.length, total: open.length };
}
