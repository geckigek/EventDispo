import { shiftToHalfOpenMinutes } from "@/lib/shift-time-overlap";

const berlin = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Berlin",
  dateStyle: "short",
  timeStyle: "medium",
});

/** Uhrzeit in Deutschland als Zeitpunkt, mit Sommer- und Winterzeit */
function berlinTime(day: Date, minutes: number): Date {
  const wall = day.getTime() + minutes * 60_000;
  let utc = wall;
  for (let i = 0; i < 2; i++) utc += wall - Date.parse(`${berlin.format(utc).replace(" ", "T")}Z`);
  return new Date(utc);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escapeText = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Zeilen dürfen höchstens 75 Byte lang sein. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  for (const char of line) {
    if (Buffer.byteLength(part + char) > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = "";
    }
    part += char;
  }
  return [...parts, part].join("\r\n ");
}

/** Kalenderdatei für eine Schicht */
export function shiftCalendarFile(shift: {
  /** Bleibt bei erneutem Versand gleich, damit Kalender den Termin aktualisieren statt verdoppeln. */
  uid: string;
  title: string;
  location: string;
  description: string;
  /** Mitternacht UTC */
  day: Date;
  startTime: string;
  endTime: string | null;
}): string {
  const { start, end } = shiftToHalfOpenMinutes(shift.startTime, shift.endTime);
  // Endet die Schicht nach Mitternacht, liefert shiftToHalfOpenMinutes nur das Tagesende.
  const endsNextDay = !!shift.endTime?.trim() && end === 24 * 60;
  const realEnd = endsNextDay ? 24 * 60 + shiftToHalfOpenMinutes(shift.endTime!, null).start : Math.max(end, start + 60);
  const now = new Date();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EventDispo//Schichtplan//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${shift.uid}@eventdispo`,
    `DTSTAMP:${stamp(now)}`,
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTART:${stamp(berlinTime(shift.day, start))}`,
    `DTEND:${stamp(berlinTime(shift.day, realEnd))}`,
    `SUMMARY:${escapeText(shift.title)}`,
    `LOCATION:${escapeText(shift.location)}`,
    `DESCRIPTION:${escapeText(shift.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
