import { NextResponse } from "next/server";
import { z } from "zod";
import { AssignmentStatus, EventLifecycleStatus, Prisma, SelfSignupStatus, SystemRole } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { isShiftOpenForSelfSignup } from "@/lib/self-signup-policy";
import { notifyVolunteer } from "@/lib/notifications";
import { sendShiftConfirmation } from "@/lib/shift-confirmation";
import { mailHelperRejected, mailPlannerRequested } from "@/lib/shift-mails";
import { shiftTimesOverlap } from "@/lib/shift-time-overlap";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";
import { checkStationAge, findAgeIssues } from "@/lib/station-age";
import { volunteerHasTimeOverlapOnEventDay } from "@/lib/volunteer-shift-overlap";

type Params = { params: Promise<{ id: string }> };

const slotInclude = {
  shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } },
} satisfies Prisma.ShiftSlotInclude;

class SlotTakenError extends Error {}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

const postSchema = z.object({ shiftSlotIds: z.array(z.string().min(1)).min(1).max(50) });

/** Helfer fragen eine oder mehrere freie Schichten an. Entweder werden alle reserviert oder keine. */
export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) return fail("Nicht angemeldet", 401);
  if (session.user.role !== SystemRole.HELPER) return fail("Nur für Helfer-Accounts", 403);

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Bitte mindestens eine Schicht auswählen.", 400);

  const [volunteer, event] = await Promise.all([
    prisma.volunteer.findUnique({ where: { userId: session.user.userId } }),
    prisma.event.findUnique({ where: { id: params.id } }),
  ]);
  if (!volunteer) {
    return fail("Dein Konto ist noch keinem Helfer-Eintrag zugeordnet. Bitte wende dich an die Planung.", 400);
  }
  if (event?.lifecycleStatus !== EventLifecycleStatus.REGISTRATION_OPEN) {
    return fail("Schichten können nur bei Status „Anmeldung offen“ angefragt werden.", 400);
  }

  const ids = Array.from(new Set(parsed.data.shiftSlotIds));
  const slots = await prisma.shiftSlot.findMany({
    where: { id: { in: ids }, shift: { task: { area: { eventDay: { eventId: params.id } } } } },
    include: slotInclude,
  });
  if (slots.length !== ids.length) return fail("Schichtplatz nicht gefunden", 404);
  slots.sort(compareSlotsByTime);

  const tooYoung = (await findAgeIssues([volunteer], slots.map((s) => s.shift.task.name))).find((i) => i.tooYoung);
  if (tooYoung) return fail(`„${tooYoung.station}“ ist erst ab ${tooYoung.minAge} Jahren möglich.`, 409);

  for (const [i, slot] of Array.from(slots.entries())) {
    const { shift } = slot;
    const day = shift.task.area.eventDay;
    if (
      slot.isClosed ||
      !isShiftOpenForSelfSignup(day.kind, day.setupSignupEnabled, day.teardownSignupEnabled, shift.kind)
    ) {
      return fail(`„${shift.label}“ ist nicht für die Anmeldung freigegeben.`, 400);
    }
    const overlapsSelection = slots
      .slice(0, i)
      .some(
        (o) =>
          o.shift.task.area.eventDayId === day.id &&
          shiftTimesOverlap(o.shift.startTime, o.shift.endTime, shift.startTime, shift.endTime),
      );
    if (
      overlapsSelection ||
      (await volunteerHasTimeOverlapOnEventDay(volunteer.id, day.id, slot.id, shift.startTime, shift.endTime))
    ) {
      return fail(`„${shift.label}“ überschneidet sich zeitlich mit einer anderen Schicht von dir.`, 409);
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const slot of slots) {
        const reserved = { volunteerId: volunteer.id, status: AssignmentStatus.RESERVED_SELF, inviteSentAt: null };
        // Nur freie Plätze übernehmen; bei gleichzeitigen Anfragen gewinnt die erste.
        const { count } = await tx.assignment.updateMany({
          where: { shiftSlotId: slot.id, volunteerId: null },
          data: reserved,
        });
        if (count === 0) {
          const existing = await tx.assignment.findUnique({ where: { shiftSlotId: slot.id }, select: { id: true } });
          if (existing) throw new SlotTakenError(slot.shift.label);
          await tx.assignment.create({ data: { shiftSlotId: slot.id, ...reserved } });
        }
        await tx.selfSignupRequest.upsert({
          where: { shiftSlotId_volunteerId: { shiftSlotId: slot.id, volunteerId: volunteer.id } },
          create: { shiftSlotId: slot.id, volunteerId: volunteer.id },
          update: { status: SelfSignupStatus.PENDING, createdAt: new Date() },
        });
      }
    });
  } catch (e) {
    if (e instanceof SlotTakenError) {
      return fail(`„${e.message}“ wurde gerade vergeben. Es wurde nichts angefragt, bitte passe deine Auswahl an.`, 409);
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("Eine der Schichten wurde gerade vergeben. Bitte passe deine Auswahl an.", 409);
    }
    throw e;
  }

  await logActivity({ action: "shift.requested", eventId: event.id, person: volunteer, slots });
  await mailPlannerRequested(event.id, volunteer.fullName, slots.map(slotDetails));
  return NextResponse.json({ ok: true, requested: slots.length });
}

const patchSchema = z.object({
  requestIds: z.array(z.string().min(1)).min(1).max(200),
  approve: z.boolean(),
  ageConfirmed: z.boolean().optional(),
});

/** Planung sagt Anfragen zu oder ab. Jede Person bekommt eine gemeinsame Mail für alle Schichten. */
export async function PATCH(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) return fail("Nicht angemeldet", 401);
  const event = await getWritableEvent(session.user, params.id);
  if (!event) return fail("Keine Berechtigung", 403);

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Ungültige Daten", 400);
  const { approve } = parsed.data;

  const requests = await prisma.selfSignupRequest.findMany({
    where: {
      id: { in: parsed.data.requestIds },
      status: SelfSignupStatus.PENDING,
      shiftSlot: { shift: { task: { area: { eventDay: { eventId: params.id } } } } },
    },
    include: { volunteer: true, shiftSlot: { include: slotInclude } },
  });
  if (requests.length === 0) return fail("Anfrage ist nicht mehr offen", 410);
  requests.sort((a, b) => compareSlotsByTime(a.shiftSlot, b.shiftSlot));

  if (approve) {
    for (const r of requests) {
      const ageError = await checkStationAge([r.volunteer], [r.shiftSlot.shift.task.name], parsed.data.ageConfirmed);
      if (ageError) return ageError;
    }
  }

  const decided = new Map<string, typeof requests>();
  let outdated = 0;
  for (const request of requests) {
    const ok = await prisma.$transaction(async (tx) => {
      const { count } = await tx.assignment.updateMany({
        where: {
          shiftSlotId: request.shiftSlotId,
          volunteerId: request.volunteerId,
          status: AssignmentStatus.RESERVED_SELF,
        },
        data: approve
          ? { status: AssignmentStatus.CONFIRMED }
          : { volunteerId: null, status: AssignmentStatus.DRAFT },
      });
      if (count === 0) return false;
      await tx.selfSignupRequest.update({
        where: { id: request.id },
        data: { status: approve ? SelfSignupStatus.APPROVED : SelfSignupStatus.REJECTED },
      });
      return true;
    });
    if (!ok) {
      outdated += 1;
      continue;
    }
    decided.set(request.volunteerId, [...(decided.get(request.volunteerId) ?? []), request]);
  }

  let mailFailed = false;
  for (const group of Array.from(decided.values())) {
    const { volunteer } = group[0];
    const shifts = group.map((r) => slotDetails(r.shiftSlot));
    await logActivity({
      action: approve ? "shift.request_approved" : "shift.request_rejected",
      eventId: event.id,
      person: volunteer,
      slots: group.map((r) => r.shiftSlot),
    });
    await notifyVolunteer(volunteer, event.id, approve ? "SHIFT_CONFIRMED" : "SHIFT_REJECTED", shifts);
    const sent = approve
      ? await sendShiftConfirmation(group.map((r) => r.shiftSlotId))
      : await mailHelperRejected(volunteer, event, shifts);
    if (!sent) mailFailed = true;
  }

  if (decided.size === 0) return fail("Der Platz wurde inzwischen anders vergeben.", 409);
  return NextResponse.json({ ok: true, outdated, mailFailed });
}
