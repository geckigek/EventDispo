"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { parseShiftText, setShiftTextCount, type ParsedShift } from "@/lib/structure";
import { chipClass } from "./ShiftChip";
import { inputClass, labelClass } from "./styles";

/** Station in einer Zeile anlegen: Name, Zeiten als Text, Plätze. Zeiten bleiben für die nächste Station stehen. */
export function AddStationForm({ onAdd }: { onAdd: (name: string, shifts: ParsedShift[]) => void }) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const timesRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [times, setTimes] = useState("10-14, 14-18");
  const [count, setCount] = useState("2");

  const parsed = parseShiftText(times, Number(count));
  const shifts = "shifts" in parsed ? parsed.shifts : [];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return nameRef.current?.focus();
    if (shifts.length === 0) return timesRef.current?.focus();
    onAdd(name.trim(), shifts);
    setName("");
    nameRef.current?.focus();
  }

  return (
    <form
      onSubmit={submit}
      className="grid grid-cols-[minmax(0,1fr)_5rem] items-end gap-3 border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/50 md:grid-cols-[12rem_minmax(0,1fr)_5rem_auto]"
    >
      <div className="col-span-2 md:col-span-1">
        <label htmlFor={`${id}-name`} className={labelClass}>
          Neue Station
        </label>
        <input
          id={`${id}-name`}
          ref={nameRef}
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Grill"
          autoComplete="off"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${id}-times`} className={labelClass}>
          Zeiten, mit Komma getrennt
        </label>
        <input
          id={`${id}-times`}
          ref={timesRef}
          value={times}
          onChange={(e) => setTimes(e.target.value)}
          autoComplete="off"
          aria-describedby={`${id}-preview`}
          aria-invalid={"invalid" in parsed}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${id}-count`} className={labelClass}>
          Plätze
        </label>
        <input
          id={`${id}-count`}
          type="number"
          min={1}
          max={40}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          className={inputClass}
        />
      </div>
      <button type="submit" className="btn-primary col-span-2 h-10 md:col-span-1">
        Hinzufügen
      </button>
      <div
        id={`${id}-preview`}
        className="col-span-full flex min-h-10 flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400"
      >
        {"invalid" in parsed ? (
          <span className="text-red-700 dark:text-red-400">
            „{parsed.invalid}“ verstehe ich nicht. Beispiel: 10-14 x2, 14:30-18 x4, 18-Ende
          </span>
        ) : shifts.length === 0 ? (
          "Beispiel: 10-14 x2, 14-18 x4, 18-Ende"
        ) : (
          <>
            Ergibt
            {shifts.map((s, i) => (
              <label key={i} className={`${chipClass} !py-0.5`}>
                {s.startTime}–{s.endTime ?? "Ende"}
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={s.slotCount}
                  aria-label={`Plätze ${s.startTime} bis ${s.endTime ?? "Ende"}`}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n >= 1 && n <= 40) setTimes(setShiftTextCount(times, i, n));
                  }}
                  className="h-8 w-14 border border-slate-400 bg-white px-2 dark:border-slate-500 dark:bg-slate-950"
                />
                <span className="text-slate-600 dark:text-slate-400">Plätze</span>
              </label>
            ))}
            <span className="w-full">Unterschiedlich viele Plätze? Hier ändern oder gleich tippen: 10-14 x2, 14-18 x4</span>
          </>
        )}
      </div>
    </form>
  );
}
