import { CompetingInviteStatus, EventLifecycleStatus, OfferBundleStatus, ReplacementMode } from "@prisma/client";
import { after } from "next/server";
import { logActivity } from "@/lib/activity-log";
import { resolveSmtpConfig } from "@/lib/mail";
import { notifyHelperDeclined } from "@/lib/notifications";
import { applyPlan, suggestPlan, type PlanChoice } from "@/lib/plan-suggest";
import { prisma } from "@/lib/prisma";
import { mailPlannerDeclined, type Replacement } from "@/lib/shift-mails";
import { findUnsentShifts, sendShiftRequest } from "@/lib/shift-request";
import { slotDetails } from "@/lib/slot-context";
import { todayDate } from "@/lib/station-history";

type DeclinedSlot = Parameters<typeof slotDetails>[0] & {
  id: string;
  shift: { task: { area: { eventDay: { id: string } } } };
};

/**
 * Nach einer gespeicherten Absage: sucht Ersatz, soweit für die Veranstaltung eingeschaltet, und informiert
 * die Planung. Läuft erst nach der Antwort, damit die absagende Person nicht auf den Mailversand wartet.
 */
export function handleDecline(eventId: string, volunteerName: string, slots: DeclinedSlot[]) {
  after(async () => {
    await notifyHelperDeclined(eventId, volunteerName, slots.map(slotDetails));
    const replacements = await replaceDeclined(eventId, slots).catch((e) => {
      console.error("[nachruecken]", e);
      return [];
    });
    await mailPlannerDeclined(eventId, volunteerName, slots.map(slotDetails), replacements);
  });
}

/** Hat die Schicht schon begonnen oder ist der Tag vorbei? */
function hasStarted({ shift }: DeclinedSlot): boolean {
  const { date } = shift.task.area.eventDay;
  const today = todayDate();
  if (date.getTime() !== today.getTime()) return date < today;
  const now = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  return shift.startTime <= now.format(new Date());
}

/** Wer bei dieser Veranstaltung schon abgesagt hat, soll nicht gleich die nächste Anfrage bekommen. */
async function findDecliners(eventId: string): Promise<Set<string>> {
  const [invites, bundles] = await Promise.all([
    prisma.slotCompetingInvite.findMany({
      where: {
        status: CompetingInviteStatus.DECLINED,
        shiftSlot: { shift: { task: { area: { eventDay: { eventId } } } } },
      },
      select: { volunteerId: true },
    }),
    prisma.offerBundle.findMany({
      where: { eventId, status: OfferBundleStatus.CANCELLED },
      select: { volunteerId: true },
    }),
  ]);
  return new Set([...invites, ...bundles].map((d) => d.volunteerId));
}

/** Trägt für frei gewordene Plätze die nächste passende Person ein und fragt sie je nach Einstellung an. */
async function replaceDeclined(eventId: string, declined: DeclinedSlot[]): Promise<Replacement[]> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { name: true, replacementMode: true, lifecycleStatus: true },
  });
  if (!event || event.replacementMode === ReplacementMode.OFF) return [];
  if (event.lifecycleStatus === EventLifecycleStatus.EVENT_COMPLETED) return [];
  const slots = declined.filter((s) => !hasStarted(s));
  const askLast = await findDecliners(eventId);

  const entered: PlanChoice[] = [];
  const unfilled = new Set<string>();
  for (const dayId of new Set(slots.map((s) => s.shift.task.area.eventDay.id))) {
    const open = new Set(slots.filter((s) => s.shift.task.area.eventDay.id === dayId).map((s) => s.id));
    // Bei gleichzeitigen Absagen kann die gewählte Person inzwischen vergeben sein, dann neu suchen.
    for (let attempt = 0; attempt < 3 && open.size > 0; attempt++) {
      const { shifts } = await suggestPlan(eventId, dayId, { replace: { slotIds: open, askLast } });
      const found = shifts.flatMap((s) => s.slots);
      // Plätze, die noch bei anderen angefragt oder schon wieder vergeben sind, fehlen in der Liste.
      for (const id of open) if (!found.some((s) => s.id === id)) open.delete(id);
      const choices = found.flatMap((s) => (s.volunteerId ? [{ slotId: s.id, volunteerId: s.volunteerId }] : []));
      if (choices.length === 0) break;
      for (const choice of await applyPlan(eventId, dayId, choices)) {
        entered.push(choice);
        await logActivity({
          action: "shift.assigned",
          actor: "system",
          eventId,
          personId: choice.volunteerId,
          slotIds: [choice.slotId],
          details: "Nachgerückt nach einer Absage",
        });
        open.delete(choice.slotId);
      }
    }
    open.forEach((id) => unfilled.add(id));
  }

  const people = await prisma.volunteer.findMany({
    where: { id: { in: entered.map((c) => c.volunteerId) } },
    select: { id: true, fullName: true, email: true },
  });
  // Ohne eingerichteten Mailversand bleibt es beim Eintragen.
  const ask = event.replacementMode === ReplacementMode.ASK && (await resolveSmtpConfig()) !== null;
  const states = new Map<string, Replacement["state"]>();
  for (const person of ask ? people : []) {
    // Nur die Ersatzplätze: Andere Entwürfe der Person hat die Planung noch nicht freigegeben.
    const slotIds = entered.filter((c) => c.volunteerId === person.id).map((c) => c.slotId);
    try {
      const unsent = await findUnsentShifts(eventId, person.id, slotIds);
      if (unsent.length > 0) {
        await sendShiftRequest(person, event.name, unsent);
        await logActivity({ action: "shift.request_sent", actor: "system", eventId, person, slots: unsent });
      }
      unsent.forEach((s) => states.set(s.id, "asked"));
    } catch (e) {
      console.error("[nachruecken] Anfrage nicht verschickt:", e);
      slotIds.forEach((id) => states.set(id, "failed"));
    }
  }

  return slots.flatMap((slot): Replacement[] => {
    if (unfilled.has(slot.id)) return [{ slot: slotDetails(slot), state: "none" }];
    const person = people.find((p) => entered.some((c) => c.slotId === slot.id && c.volunteerId === p.id));
    return person
      ? [{ slot: slotDetails(slot), state: states.get(slot.id) ?? "entered", person: person.fullName }]
      : [];
  });
}
