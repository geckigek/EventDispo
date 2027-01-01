import { DayDispositionKind, ShiftKind } from "@prisma/client";
import { z } from "zod";

/** Aufbau eines Tages (Bereiche, Stationen, Schichten). Gemeinsam für Editor, API und Vorlagen. */

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const id = z.string().min(1).optional();

const shiftSchema = z.object({
  id,
  label: z.string().trim().min(1).max(100),
  kind: z.nativeEnum(ShiftKind),
  startTime: time,
  /** null = bis Ende */
  endTime: time.nullable(),
  slotCount: z.number().int().min(1).max(40),
});
const taskSchema = z.object({
  id,
  name: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(500).nullable(),
  shifts: z.array(shiftSchema).min(1).max(50),
});
const areaSchema = z.object({
  id,
  name: z.string().trim().min(1).max(200),
  tasks: z.array(taskSchema).min(1).max(100),
});
export const areasSchema = z.array(areaSchema).max(50);

export const templateDaySchema = z.object({
  kind: z.nativeEnum(DayDispositionKind),
  note: z.string().nullable(),
  showDispositionGrid: z.boolean(),
  setupSignupEnabled: z.boolean(),
  teardownSignupEnabled: z.boolean(),
  areas: areasSchema,
});
export const templateDaysSchema = z.array(templateDaySchema).min(1).max(60);

export type StructureShift = z.infer<typeof shiftSchema> & {
  /** Eingeteilte oder angefragte Personen, nur vom Server geliefert */
  busy?: number;
};
export type StructureTask = Omit<z.infer<typeof taskSchema>, "shifts"> & { shifts: StructureShift[] };
export type StructureArea = Omit<z.infer<typeof areaSchema>, "tasks"> & { tasks: StructureTask[] };
export type TemplateDay = z.infer<typeof templateDaySchema>;

export type StructureDay = {
  id: string;
  /** ISO-Datum */
  date: string;
  kind: DayDispositionKind;
  /** Stand beim Laden; beim Speichern wird damit erkannt, ob jemand anderes geändert hat. */
  version: string;
  areas: StructureArea[];
};

export const DAY_KIND_LABELS: Record<DayDispositionKind, string> = {
  NO_DISPO: "Keine Dispo (Feiertag)",
  SETUP: "Aufbau",
  TEARDOWN: "Abbau",
  EVENT: "Veranstaltung",
  SETUP_AND_EVENT: "Aufbau + Veranstaltung",
  TEARDOWN_AND_EVENT: "Abbau + Veranstaltung",
  CUSTOM: "Individuell",
};

export const SHIFT_KIND_LABELS: Record<ShiftKind, string> = {
  EVENT: "Veranstaltung",
  SETUP: "Aufbau",
  TEARDOWN: "Abbau",
};

/** Mögliche Schicht-Arten eines Tages, die erste ist der Standard. */
export function shiftKindsForDay(kind: DayDispositionKind): ShiftKind[] {
  switch (kind) {
    case "SETUP":
      return ["SETUP"];
    case "TEARDOWN":
      return ["TEARDOWN"];
    case "SETUP_AND_EVENT":
      return ["EVENT", "SETUP"];
    case "TEARDOWN_AND_EVENT":
      return ["EVENT", "TEARDOWN"];
    case "CUSTOM":
      return ["EVENT", "SETUP", "TEARDOWN"];
    default:
      return ["EVENT"];
  }
}

/** Kopie ohne Datenbank-IDs und Belegung. Mit `kind` passen sich die Schicht-Arten dem Zieltag an. */
export function copyAreas(areas: StructureArea[], kind?: DayDispositionKind): StructureArea[] {
  const allowed = kind ? shiftKindsForDay(kind) : null;
  return areas.map((a) => ({
    name: a.name,
    tasks: a.tasks.map((t) => ({
      name: t.name,
      subtitle: t.subtitle,
      shifts: t.shifts.map((s) => ({
        label: s.label,
        kind: allowed && !allowed.includes(s.kind) ? allowed[0] : s.kind,
        startTime: s.startTime,
        endTime: s.endTime,
        slotCount: s.slotCount,
      })),
    })),
  }));
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function structureSummary(areas: StructureArea[]): string {
  const tasks = areas.flatMap((a) => a.tasks);
  const places = tasks.flatMap((t) => t.shifts).reduce((n, s) => n + (s.slotCount || 0), 0);
  return `${plural(tasks.length, "Station", "Stationen")}, ${plural(places, "Platz", "Plätze")}`;
}

export function daysLabel(n: number): string {
  return plural(n, "Tag", "Tage");
}

export type ParsedShift = { startTime: string; endTime: string | null; slotCount: number };

const SHIFT_TEXT = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|bis)\s*(?:(\d{1,2})(?:[:.](\d{2}))?|ende)?(?:\s*[x×]\s*(\d{1,2}))?$/i;
const splitShiftText = (text: string) =>
  text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Liest „10-14 x2, 14:30-18, 18-Ende“. Ohne „x“ gilt `defaultCount`. */
export function parseShiftText(text: string, defaultCount: number): { shifts: ParsedShift[] } | { invalid: string } {
  const shifts: ParsedShift[] = [];
  for (const part of splitShiftText(text)) {
    const m = part.match(SHIFT_TEXT);
    if (!m) return { invalid: part };
    const toTime = (h: string, min = "00") => {
      const hour = Number(h);
      if (hour > 24 || Number(min) > 59 || (hour === 24 && Number(min) > 0)) return null;
      return `${String(hour % 24).padStart(2, "0")}:${min}`;
    };
    const startTime = toTime(m[1], m[2]);
    const endTime = m[3] ? toTime(m[3], m[4]) : null;
    const slotCount = m[5] ? Number(m[5]) : defaultCount;
    if (!startTime || (m[3] && !endTime) || startTime === endTime || !(slotCount >= 1 && slotCount <= 40)) {
      return { invalid: part };
    }
    shifts.push({ startTime, endTime, slotCount });
  }
  return { shifts };
}

/** Setzt die Platzzahl der n-ten Schicht im Eingabetext. */
export function setShiftTextCount(text: string, index: number, count: number): string {
  return splitShiftText(text)
    .map((p, i) => (i === index ? `${p.replace(/\s*[x×]\s*\d+$/i, "")} x${count}` : p))
    .join(", ");
}
