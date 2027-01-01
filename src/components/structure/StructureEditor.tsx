"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { DayDispositionKind } from "@prisma/client";
import { Modal } from "@/components/Modal";
import {
  copyAreas,
  DAY_KIND_LABELS,
  shiftKindsForDay,
  structureSummary,
  type StructureArea,
  type StructureTask,
} from "@/lib/structure";
import { AddStationForm } from "./AddStationForm";
import { ShiftChip } from "./ShiftChip";
import { StationEditor } from "./StationEditor";
import { dangerButton, inputClass, linkButton, mutedText } from "./styles";

export type EditorDay = { title: string; kind: DayDispositionKind; areas: StructureArea[] };
export type AffectedPerson = { name: string; shift: string; mail: boolean };
export type SaveResult =
  | { ok: true; days: StructureArea[][]; message: string }
  | { ok: false; error: string; affected?: AffectedPerson[]; reload?: boolean };

const defaultLabel = (i: number) => `Schicht ${i + 1}`;

/** Automatisch vergebene Namen („Schicht 2“) sind im Editor leer und werden beim Speichern neu gezählt. */
const mapLabels = (days: StructureArea[][], fn: (label: string, i: number) => string): StructureArea[][] =>
  days.map((areas) =>
    areas.map((a) => ({
      ...a,
      tasks: a.tasks.map((t) => ({ ...t, shifts: t.shifts.map((s, i) => ({ ...s, label: fn(s.label, i) })) })),
    })),
  );
const forEditor = (days: StructureArea[][]) => mapLabels(days, (l, i) => (l === defaultLabel(i) ? "" : l));
const forSaving = (days: StructureArea[][]) => mapLabels(days, (l, i) => l.trim() || defaultLabel(i));

function findProblem(areas: StructureArea[]): string | null {
  for (const a of areas) {
    if (!a.name.trim()) return "Ein Bereich hat keinen Namen.";
    if (a.tasks.length === 0) return `Der Bereich „${a.name}“ hat noch keine Station.`;
    for (const t of a.tasks) {
      if (!t.name.trim()) return `Im Bereich „${a.name}“ hat eine Station keinen Namen.`;
      for (const s of t.shifts) {
        if (!s.startTime || s.endTime === "") return `Bei „${t.name}“ fehlt eine Uhrzeit.`;
        if (s.startTime === s.endTime) return `Bei „${t.name}“ sind Beginn und Ende gleich.`;
        if (s.slotCount < 1 || s.slotCount > 40) return `Bei „${t.name}“ müssen es 1 bis 40 Plätze sein.`;
      }
    }
  }
  return null;
}

type Notice = { text: string; error?: boolean; reload?: boolean };

/** Bearbeitet den Aufbau aller Tage einer Veranstaltung oder Vorlage. Der Ausgangsstand wird nur beim Einhängen gelesen. */
export function StructureEditor({
  days: initial,
  onSave,
  onReload,
  onDirtyChange,
  actions,
}: {
  days: EditorDay[];
  onSave: (days: StructureArea[][], changed: number[], confirmed: boolean) => Promise<SaveResult>;
  onReload?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  actions?: (dirty: boolean) => ReactNode;
}) {
  const [saved, setSaved] = useState(() => forEditor(initial.map((d) => d.areas)));
  const [days, setDays] = useState(saved);
  const [history, setHistory] = useState<StructureArea[][][]>([]);
  const [lastTag, setLastTag] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState(() =>
    Math.max(0, initial.findIndex((d) => d.kind !== "NO_DISPO")),
  );
  const [open, setOpen] = useState<[number, number] | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState(false);
  const [newArea, setNewArea] = useState("");
  const [copyTarget, setCopyTarget] = useState<number | null>(null);
  const [affected, setAffected] = useState<AffectedPerson[] | null>(null);

  const changed = days.flatMap((d, i) => (JSON.stringify(d) === JSON.stringify(saved[i]) ? [] : [i]));
  const dirty = changed.length > 0;

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(mutate: (days: StructureArea[][]) => void, opts: { tag?: string; message?: string } = {}) {
    const tag = opts.tag ?? null;
    if (!tag || tag !== lastTag) setHistory((h) => [...h.slice(-49), days]);
    setLastTag(tag);
    const next = structuredClone(days);
    mutate(next);
    setDays(next);
    setNotice(opts.message ? { text: opts.message } : null);
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setDays(previous);
    setHistory(history.slice(0, -1));
    setLastTag(null);
    setOpen(null);
    setNotice(null);
  }

  async function save(confirmed: boolean) {
    setAffected(null);
    for (const i of changed) {
      const problem = findProblem(days[i]);
      if (problem) {
        setDayIndex(i);
        setNotice({ text: `${initial[i].title}: ${problem}`, error: true });
        return;
      }
    }
    setPending(true);
    setNotice(null);
    try {
      const r = await onSave(forSaving(days), changed, confirmed);
      if (r.ok) {
        const fresh = forEditor(r.days);
        setSaved(fresh);
        setDays(fresh);
        setHistory([]);
        setLastTag(null);
        setOpen(null);
        setNotice({ text: r.message });
      } else if (r.affected) setAffected(r.affected);
      else setNotice({ text: r.error, error: true, reload: r.reload });
    } catch {
      setNotice({ text: "Speichern fehlgeschlagen. Bitte versuche es erneut.", error: true });
    } finally {
      setPending(false);
    }
  }

  const day = initial[dayIndex];
  const areas = days[dayIndex];
  const usable = initial.flatMap((d, i) => (d.kind === "NO_DISPO" ? [] : [i]));
  const others = usable.filter((i) => i !== dayIndex);

  function addArea(e: FormEvent) {
    e.preventDefault();
    const name = newArea.trim();
    if (!name) return;
    change((d) => void d[dayIndex].push({ name, tasks: [] }));
    setNewArea("");
  }

  function copyDay(from: number, to: number) {
    change((d) => void (d[to] = copyAreas(d[from], initial[to].kind)), { message: "Tag kopiert, ohne Helfer." });
    setDayIndex(to);
    setOpen(null);
  }

  const stationRow = (task: StructureTask, ai: number, ti: number) => {
    if (open?.[0] === ai && open[1] === ti) {
      return (
        <StationEditor
          key={`open-${ti}`}
          task={task}
          dayKind={day.kind}
          canMoveUp={ti > 0}
          canMoveDown={ti < areas[ai].tasks.length - 1}
          onChange={(mutate, tag) =>
            change((d) => mutate(d[dayIndex][ai].tasks[ti]), { tag: tag && `${dayIndex}-${ai}-${ti}-${tag}` })
          }
          onMove={(by) => {
            change((d) => {
              const list = d[dayIndex][ai].tasks;
              [list[ti], list[ti + by]] = [list[ti + by], list[ti]];
            });
            setOpen([ai, ti + by]);
          }}
          onDuplicate={() => {
            change(
              (d) => {
                const [copy] = copyAreas([{ name: "", tasks: [task] }])[0].tasks;
                d[dayIndex][ai].tasks.splice(ti + 1, 0, { ...copy, name: `${task.name} (Kopie)` });
              },
              { message: "Station dupliziert." },
            );
            setOpen([ai, ti + 1]);
          }}
          onDelete={() => {
            change((d) => void d[dayIndex][ai].tasks.splice(ti, 1), { message: `„${task.name}“ gelöscht.` });
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      );
    }
    return (
      <div
        key={ti}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-slate-200 py-2.5 pl-4 pr-2 dark:border-slate-700 md:grid-cols-[12rem_minmax(0,1fr)_auto]"
      >
        <div className="min-w-0 break-words text-sm">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{task.name || "Ohne Namen"}</span>
          {task.subtitle && <span className="block text-xs text-slate-600 dark:text-slate-400">{task.subtitle}</span>}
        </div>
        <div className="col-span-2 row-start-2 flex flex-wrap gap-2 md:col-span-1 md:row-start-auto">
          {task.shifts.map((s, i) => (
            <ShiftChip key={i} shift={s} />
          ))}
        </div>
        <button
          type="button"
          className={linkButton}
          onClick={() => setOpen([ai, ti])}
          aria-label={`${task.name} bearbeiten`}
        >
          Bearbeiten
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={mutedText}>
          Insgesamt {structureSummary(days.flat())}
        </p>
        {actions?.(dirty)}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Tag">
        {initial.map((d, i) => {
          const off = d.kind === "NO_DISPO";
          return (
            <button
              key={i}
              type="button"
              disabled={off}
              aria-pressed={i === dayIndex}
              onClick={() => {
                setDayIndex(i);
                setOpen(null);
                setNotice(null);
              }}
              className={`border px-4 py-2 text-left text-sm font-semibold disabled:opacity-50 ${
                i === dayIndex
                  ? "border-brand-blue bg-brand-blue/10 text-brand-blue dark:border-sky-400 dark:text-sky-300"
                  : "border-slate-400 bg-white hover:bg-slate-50 dark:border-slate-500 dark:bg-slate-800 dark:hover:bg-slate-700"
              }`}
            >
              {d.title}
              <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">
                {DAY_KIND_LABELS[d.kind]}
                {!off && `, ${days[i].length > 0 ? structureSummary(days[i]) : "noch leer"}`}
              </span>
            </button>
          );
        })}
      </div>

      {usable.length === 0 ? (
        <p className={mutedText}>
          Alle Tage sind als „Keine Dispo“ markiert. Ändere unter „Tage &amp; Modi“ mindestens einen Tag.
        </p>
      ) : (
        <>
          {areas.map((area, ai) => (
            <section key={`${dayIndex}-${ai}`} className="border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
              <header className="flex flex-wrap items-center gap-x-3 bg-slate-100 py-1.5 pl-2 pr-2 dark:bg-slate-700">
                <input
                  value={area.name}
                  maxLength={200}
                  aria-label="Name des Bereichs"
                  onChange={(e) =>
                    change((d) => void (d[dayIndex][ai].name = e.target.value), { tag: `${dayIndex}-${ai}-area` })
                  }
                  className="h-10 min-w-[12rem] flex-1 border border-transparent bg-transparent px-2 text-sm font-semibold text-slate-900 hover:border-slate-400 dark:text-slate-100"
                />
                <span className="px-2 text-sm text-slate-600 dark:text-slate-300">{structureSummary([area])}</span>
                <button
                  type="button"
                  className={dangerButton}
                  onClick={() => {
                    change((d) => void d[dayIndex].splice(ai, 1), {
                      message: `Bereich „${area.name}“ gelöscht. Mit „Rückgängig“ holst du ihn zurück.`,
                    });
                    setOpen(null);
                  }}
                >
                  Bereich löschen
                </button>
              </header>
              {area.tasks.map((t, ti) => stationRow(t, ai, ti))}
              <AddStationForm
                onAdd={(name, shifts) =>
                  change(
                    (d) =>
                      void d[dayIndex][ai].tasks.push({
                        name,
                        subtitle: null,
                        shifts: shifts.map((s) => ({ ...s, label: "", kind: shiftKindsForDay(day.kind)[0] })),
                      }),
                    { message: `„${name}“ hinzugefügt.` },
                  )
                }
              />
            </section>
          ))}

          {areas.length === 0 && (
            <div className="panel space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Dieser Tag ist noch leer</h3>
              <p className={mutedText}>
                {others.some((i) => days[i].length > 0)
                  ? "Übernimm einen anderen Tag und passe ihn an, oder beginne unten mit einem Bereich."
                  : "Beginne unten mit einem Bereich, danach fügst du Stationen hinzu."}
              </p>
              <div className="flex flex-wrap gap-2">
                {others
                  .filter((i) => days[i].length > 0)
                  .map((i) => (
                    <button key={i} type="button" className="btn-secondary h-10" onClick={() => copyDay(i, dayIndex)}>
                      {initial[i].title} übernehmen
                    </button>
                  ))}
              </div>
            </div>
          )}

          <form onSubmit={addArea} className="flex flex-wrap items-center gap-3">
            <input
              value={newArea}
              maxLength={200}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Neuer Bereich, z. B. Zelt"
              aria-label="Name des neuen Bereichs"
              className={`${inputClass} max-w-xs`}
            />
            <button type="submit" className="btn-secondary h-10">
              Bereich hinzufügen
            </button>
            {areas.length > 0 && others.length > 0 && (
              <button type="button" className={`${linkButton} sm:ml-auto`} onClick={() => setCopyTarget(others[0])}>
                Diesen Tag kopieren
              </button>
            )}
          </form>
        </>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border border-slate-400 bg-white px-4 py-3 dark:border-slate-500 dark:bg-slate-800">
        <p
          role="status"
          className={`min-w-0 flex-1 text-sm ${
            notice?.error ? "font-medium text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-400"
          }`}
        >
          {notice?.text ? `${notice.text} ` : ""}
          {!notice?.error && (dirty ? "Noch nicht gespeichert." : notice ? "" : "Alles gespeichert.")}
          {notice?.reload && onReload && (
            <button type="button" className={linkButton} onClick={onReload}>
              Neu laden
            </button>
          )}
        </p>
        <button type="button" className="btn-secondary h-10" disabled={history.length === 0 || pending} onClick={undo}>
          Rückgängig
        </button>
        <button type="button" className="btn-primary h-10" disabled={!dirty || pending} onClick={() => void save(false)}>
          {pending ? "Speichern…" : "Speichern"}
        </button>
      </div>

      {copyTarget !== null && (
        <Modal title="Tag kopieren" onClose={() => setCopyTarget(null)}>
          <p>{day.title} wird ohne Helfer kopiert. Der bisherige Aufbau des Zieltags wird dabei ersetzt.</p>
          <label className="block">
            Auf welchen Tag?
            <select
              value={copyTarget}
              onChange={(e) => setCopyTarget(Number(e.target.value))}
              className={`${inputClass} mt-1`}
            >
              {others.map((i) => (
                <option key={i} value={i}>
                  {initial[i].title} ({days[i].length > 0 ? structureSummary(days[i]) : "noch leer"})
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary h-10" onClick={() => setCopyTarget(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary h-10"
              onClick={() => {
                copyDay(dayIndex, copyTarget);
                setCopyTarget(null);
              }}
            >
              Kopieren
            </button>
          </div>
        </Modal>
      )}

      {affected && (
        <Modal title="Eingeteilte Personen verlieren ihren Platz" onClose={() => setAffected(null)}>
          <p>Mit dieser Änderung entfallen belegte Plätze:</p>
          <ul className="max-h-60 space-y-2 overflow-y-auto">
            {affected.map((a, i) => (
              <li key={i}>
                <strong>{a.name}</strong>
                {a.mail && " (bekommt eine E-Mail)"}
                <span className="block text-slate-600 dark:text-slate-400">{a.shift}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary h-10" onClick={() => setAffected(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="h-10 bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
              onClick={() => void save(true)}
            >
              Trotzdem speichern
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
