"use client";

import { useEffect, useId, useRef } from "react";
import type { DayDispositionKind, ShiftKind } from "@prisma/client";
import { parseTimeToMinutes } from "@/lib/shift-time-overlap";
import { SHIFT_KIND_LABELS, shiftKindsForDay, type StructureShift, type StructureTask } from "@/lib/structure";
import { dangerButton, inputClass, labelClass, linkButton, warnBox } from "./styles";

const DAY = 24 * 60;
const toTime = (minutes: number) => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** Nächste Schicht im Anschluss, gleich lang wie die letzte. */
function followingShift(last: StructureShift): StructureShift {
  const base = { label: "", kind: last.kind, slotCount: last.slotCount };
  if (!last.startTime || !last.endTime) return { ...base, startTime: last.startTime || "10:00", endTime: null };
  const start = parseTimeToMinutes(last.startTime);
  const end = parseTimeToMinutes(last.endTime);
  return { ...base, startTime: last.endTime, endTime: toTime(end + ((end - start + DAY) % DAY)) };
}

export function StationEditor({
  task,
  dayKind,
  canMoveUp,
  canMoveDown,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
  onClose,
}: {
  task: StructureTask;
  dayKind: DayDispositionKind;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** `tag` fasst Tippen im selben Feld zu einem Rückgängig-Schritt zusammen. */
  onChange: (mutate: (task: StructureTask) => void, tag?: string) => void;
  onMove: (by: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => nameRef.current?.focus(), []);

  const allowed = shiftKindsForDay(dayKind);
  const showKind = allowed.length > 1 || task.shifts.some((s) => !allowed.includes(s.kind));
  const setShift = (i: number, patch: Partial<StructureShift>) =>
    onChange((t) => Object.assign(t.shifts[i], patch), `${i}-${Object.keys(patch)[0]}`);

  return (
    <div className="space-y-4 border-t border-slate-200 p-4 outline outline-2 -outline-offset-2 outline-brand-blue dark:border-slate-700 dark:outline-sky-400">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className={labelClass}>
            Station
          </label>
          <input
            id={`${id}-name`}
            ref={nameRef}
            value={task.name}
            maxLength={200}
            onChange={(e) => onChange((t) => void (t.name = e.target.value), "name")}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-hint`} className={labelClass}>
            Hinweis für Helfer (optional)
          </label>
          <input
            id={`${id}-hint`}
            value={task.subtitle ?? ""}
            maxLength={500}
            onChange={(e) => onChange((t) => void (t.subtitle = e.target.value || null), "hint")}
            className={inputClass}
          />
        </div>
      </div>

      <ul className="space-y-4 sm:space-y-2">
        {task.shifts.map((s, i) => {
          const f = `${id}-${i}`;
          const kinds: ShiftKind[] = allowed.includes(s.kind) ? allowed : [s.kind, ...allowed];
          return (
            <li key={i} className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <div className="w-28">
                <label htmlFor={`${f}-from`} className={labelClass}>
                  Von
                </label>
                <input
                  id={`${f}-from`}
                  type="time"
                  value={s.startTime}
                  onChange={(e) => setShift(i, { startTime: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="w-28">
                <label htmlFor={`${f}-to`} className={labelClass}>
                  Bis
                </label>
                <input
                  id={`${f}-to`}
                  type="time"
                  disabled={s.endTime === null}
                  value={s.endTime ?? ""}
                  onChange={(e) => setShift(i, { endTime: e.target.value })}
                  className={`${inputClass} disabled:opacity-50`}
                />
              </div>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={s.endTime === null}
                  onChange={(e) =>
                    setShift(i, {
                      endTime: e.target.checked ? null : toTime(parseTimeToMinutes(s.startTime || "10:00") + 240),
                    })
                  }
                />
                bis Ende
              </label>
              <div className="w-20">
                <label htmlFor={`${f}-count`} className={labelClass}>
                  Plätze
                </label>
                <input
                  id={`${f}-count`}
                  type="number"
                  min={1}
                  max={40}
                  value={s.slotCount || ""}
                  onChange={(e) => setShift(i, { slotCount: Math.trunc(Number(e.target.value)) || 0 })}
                  className={inputClass}
                />
              </div>
              {showKind && (
                <div className="w-36">
                  <label htmlFor={`${f}-kind`} className={labelClass}>
                    Art
                  </label>
                  <select
                    id={`${f}-kind`}
                    value={s.kind}
                    onChange={(e) => setShift(i, { kind: e.target.value as ShiftKind })}
                    className={inputClass}
                  >
                    {kinds.map((k) => (
                      <option key={k} value={k}>
                        {SHIFT_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="min-w-[9rem] flex-1">
                <label htmlFor={`${f}-label`} className={labelClass}>
                  Name (optional)
                </label>
                <input
                  id={`${f}-label`}
                  value={s.label}
                  maxLength={100}
                  placeholder={`Schicht ${i + 1}`}
                  onChange={(e) => setShift(i, { label: e.target.value })}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                disabled={task.shifts.length < 2}
                onClick={() => onChange((t) => void t.shifts.splice(i, 1))}
                aria-label={`Schicht ${i + 1} löschen`}
                className={dangerButton}
              >
                Löschen
              </button>
            </li>
          );
        })}
      </ul>

      {task.shifts.some((s) => s.busy) && (
        <p className={warnBox}>
          Hier sind schon Personen eingeteilt. Sie behalten ihren Platz, werden über geänderte Zeiten aber nicht
          automatisch informiert.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-secondary h-10"
          onClick={() => onChange((t) => void t.shifts.push(followingShift(t.shifts[t.shifts.length - 1])))}
        >
          Schicht anhängen
        </button>
        <button type="button" className="btn-secondary h-10" onClick={onDuplicate}>
          Station duplizieren
        </button>
        <button type="button" className={linkButton} disabled={!canMoveUp} onClick={() => onMove(-1)}>
          Nach oben
        </button>
        <button type="button" className={linkButton} disabled={!canMoveDown} onClick={() => onMove(1)}>
          Nach unten
        </button>
        <button type="button" className={dangerButton} onClick={onDelete}>
          Station löschen
        </button>
        <button type="button" className="btn-primary h-10 sm:ml-auto" onClick={onClose}>
          Fertig
        </button>
      </div>
    </div>
  );
}
