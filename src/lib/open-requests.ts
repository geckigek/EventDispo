import { createHash } from "crypto";
import { AssignmentStatus } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { resolveSmtpConfig } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { findUnsentShifts, sendShiftRequest } from "@/lib/shift-request";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";
import { findAgeIssues } from "@/lib/station-age";
import { todayDate } from "@/lib/station-history";

export type OpenRequest = {
  id: string;
  name: string;
  shifts: { slotId: string; text: string }[];
  /** Grund, warum diese Person nicht angefragt werden kann */
  blocked: string | null;
};
export type OpenRequests = {
  people: OpenRequest[];
  /** Gehört zu genau dieser Liste. Ändert sie sich, gilt er nicht mehr. */
  code: string;
  mailReady: boolean;
};
export type SendResult = { sent: number; failed: { name: string; reason: string }[] };

/** So viele Fehler nacheinander sprechen für ein Problem mit dem Mailserver. */
const MAX_FAILURES = 3;

/**
 * Wer an diesem Tag eingeteilt, aber noch nicht angefragt ist. Jede Person bekommt eine einzige Mail,
 * deshalb stehen auch ihre offenen Schichten an den anderen Tagen der Veranstaltung in der Liste.
 */
export async function loadOpenRequests(
  eventId: string,
  eventDayId: string,
  areaId?: string | null,
): Promise<OpenRequests> {
  const slots = await prisma.shiftSlot.findMany({
    where: {
      assignment: { volunteerId: { not: null }, status: AssignmentStatus.DRAFT, inviteSentAt: null },
      shift: { task: { area: { eventDay: { eventId, date: { gte: todayDate() } } } } },
    },
    include: {
      assignment: { include: { volunteer: { select: { id: true, fullName: true } } } },
      shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } },
    },
    // Feste Reihenfolge, damit derselbe Stand immer denselben Code ergibt
    orderBy: { id: "asc" },
  });
  const byPerson = new Map<string, typeof slots>();
  for (const slot of slots.sort(compareSlotsByTime)) {
    const id = slot.assignment!.volunteerId!;
    byPerson.set(id, [...(byPerson.get(id) ?? []), slot]);
  }

  const people: OpenRequest[] = [];
  for (const own of byPerson.values()) {
    const wanted = own.some(({ shift: { task } }) => task.area.eventDayId === eventDayId && (!areaId || task.areaId === areaId));
    if (!wanted) continue;
    const person = own[0].assignment!.volunteer!;
    const tooYoung = (await findAgeIssues([person], own.map((s) => s.shift.task.name))).find((i) => i.tooYoung);
    people.push({
      id: person.id,
      name: person.fullName,
      shifts: own.map((slot) => {
        const s = slotDetails(slot);
        return { slotId: slot.id, text: `${s.date}, ${s.time} · ${s.area} · ${s.shift}` };
      }),
      blocked: tooYoung ? `Für „${tooYoung.station}“ zu jung eingetragen (ab ${tooYoung.minAge})` : null,
    });
  }
  people.sort((a, b) => a.name.localeCompare(b.name, "de") || a.id.localeCompare(b.id));
  return {
    people,
    code: createHash("sha256").update(JSON.stringify(people)).digest("hex").slice(0, 16),
    mailReady: (await resolveSmtpConfig()) !== null,
  };
}

/** Verschickt genau die Anfragen dieser Liste. Gesperrte Personen werden ausgelassen. */
export async function sendOpenRequests(
  eventId: string,
  people: OpenRequest[],
  actor?: Parameters<typeof logActivity>[0]["actor"],
): Promise<SendResult> {
  const [event, volunteers] = await Promise.all([
    prisma.event.findUniqueOrThrow({ where: { id: eventId }, select: { name: true } }),
    prisma.volunteer.findMany({
      where: { id: { in: people.map((p) => p.id) } },
      select: { id: true, fullName: true, email: true },
    }),
  ]);
  const result: SendResult = { sent: 0, failed: [] };
  let failures = 0;
  for (const { id, name, shifts, blocked } of people) {
    if (blocked) continue;
    if (failures >= MAX_FAILURES) {
      result.failed.push({ name, reason: "Nicht versucht, weil der Versand mehrmals gescheitert ist." });
      continue;
    }
    const volunteer = volunteers.find((v) => v.id === id);
    const slots = await findUnsentShifts(eventId, id, shifts.map((s) => s.slotId));
    if (!volunteer || slots.length !== shifts.length) {
      result.failed.push({ name, reason: "Inzwischen schon angefragt oder umgeplant." });
      continue;
    }
    try {
      await sendShiftRequest(volunteer, event.name, slots);
    } catch (e) {
      failures++;
      result.failed.push({ name, reason: e instanceof Error ? e.message : "E-Mail konnte nicht gesendet werden." });
      continue;
    }
    failures = 0;
    result.sent++;
    await logActivity({ action: "shift.request_sent", actor, eventId, person: volunteer, slots });
  }
  return result;
}
