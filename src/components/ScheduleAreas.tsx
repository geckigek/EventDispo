import type { ReactNode } from "react";
import { shiftDisplayLabel, shiftOccupancy, shiftTimeRange } from "@/lib/shift-display";

type BaseSlot = {
  id: string;
  isClosed: boolean;
  taken?: boolean;
  assignment: { volunteer: unknown; status: string } | null;
};
type BaseShift = { id: string; label: string; startTime: string; endTime: string | null; slots: BaseSlot[] };
type BaseTask<H> = { id: string; name: string; subtitle: string | null; shifts: H[] };
type BaseArea<H> = { id: string; name: string; tasks: BaseTask<H>[] };

/**
 * Schichtplan je Bereich: links die Station, rechts ihre Schichten.
 * Jede Schicht trägt ihre eigene Uhrzeit, da Stationen unterschiedliche Zeiten haben können.
 */
export function ScheduleAreas<H extends BaseShift>({
  areas,
  renderSlot,
}: {
  areas: BaseArea<H>[];
  renderSlot: (slot: H["slots"][number], shift: H, task: BaseTask<H>, area: BaseArea<H>) => ReactNode;
}) {
  return (
    <div className="space-y-8">
      {areas.map((area) => (
        <section key={area.id} className="border border-slate-200 dark:border-slate-600">
          <h2 className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100">
            {area.name}
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-600">
            {area.tasks.map((task) => (
              <div key={task.id} className="grid grid-cols-1 gap-3 p-4 md:grid-cols-[180px_minmax(0,1fr)] md:gap-6">
                <div className="min-w-0 break-words">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{task.name}</h3>
                  {task.subtitle && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{task.subtitle}</p>
                  )}
                </div>
                <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-6 gap-y-5">
                  {task.shifts.map((shift) => {
                    const { filled, total } = shiftOccupancy(shift.slots);
                    const label = shiftDisplayLabel(shift.label);
                    return (
                      <div key={shift.id} className="min-w-0">
                        <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {shiftTimeRange(shift)}
                          </span>
                          {label && <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>}
                          <span
                            className={`ml-auto text-xs tabular-nums ${
                              total > 0 && filled === total
                                ? "font-medium text-emerald-700 dark:text-emerald-400"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {total === 0 ? "geschlossen" : `${filled} von ${total} besetzt`}
                          </span>
                        </div>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-1.5">
                          {shift.slots.map((slot) => (
                            <div key={slot.id} className="min-w-0">
                              {renderSlot(slot, shift, task, area)}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
