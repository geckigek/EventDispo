import { shiftDisplayLabel } from "@/lib/shift-display";
import type { StructureShift } from "@/lib/structure";

export const chipClass =
  "inline-flex items-center gap-2 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm tabular-nums text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

export function ShiftChip({ shift }: { shift: StructureShift }) {
  const label = shiftDisplayLabel(shift.label);
  return (
    <span className={chipClass}>
      {shift.startTime || "?"}–{shift.endTime ?? "Ende"}
      <span className="text-slate-600 dark:text-slate-400">
        {label && `${label}, `}
        {shift.slotCount} {shift.slotCount === 1 ? "Platz" : "Plätze"}
        {shift.busy ? `, ${shift.busy} belegt` : ""}
      </span>
    </span>
  );
}
