import { NextResponse } from "next/server";
import { AssignmentStatus, CompetingInviteStatus, OfferBundleStatus } from "@prisma/client";
import { openGroupInvites } from "@/lib/group-invites";
import { byName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { loadOwnVolunteerId } from "@/lib/dispo-session";
import { canReadEvent, getWritableEvent, isAdminOrPlanner } from "@/lib/event-access";
import { loadProposal } from "@/lib/plan-proposal";
import { loadPlanningInfo } from "@/lib/planning-info";
import { hideOthersFromHelper } from "@/lib/schedule-privacy";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const allowed = await canReadEvent(session.user, params.id);
  if (!allowed) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId");
  if (!eventDayId) {
    return NextResponse.json({ error: "eventDayId fehlt" }, { status: 400 });
  }

  const day = await prisma.eventDay.findFirst({
    where: { id: eventDayId, eventId: params.id },
    include: {
      areas: {
        orderBy: { sortOrder: "asc" },
        include: {
          tasks: {
            orderBy: { sortOrder: "asc" },
            include: {
              shifts: {
                orderBy: { sortOrder: "asc" },
                include: {
                  slots: {
                    orderBy: { index: "asc" },
                    include: {
                      assignment: { include: { volunteer: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!day) {
    return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  }

  const canWrite = !!(await getWritableEvent(session.user, params.id));
  if (!isAdminOrPlanner(session.user)) {
    hideOthersFromHelper(day, await loadOwnVolunteerId(session.user));
  } else if (!canWrite) {
    // Kontaktdaten, Notizen und der Helfer-Pool sind nur für die Planung bestimmt.
    for (const area of day.areas)
      for (const task of area.tasks)
        for (const shift of task.shifts)
          for (const { assignment } of shift.slots) {
            if (!assignment) continue;
            assignment.note = null;
            if (assignment.volunteer) Object.assign(assignment.volunteer, { email: "", phone: null, userId: null });
          }
  }

  const volunteers = canWrite ? await prisma.volunteer.findMany({ orderBy: byName }) : [];
  const roster = volunteers.map((volunteer) => ({ volunteer }));

  // Absagen aus E-Mail-Anfragen gehen nur die Planung etwas an.
  const declinedBySlot: Record<string, string[]> = {};
  /** Mehrere Personen um denselben Platz gefragt, Antwort noch offen */
  const askedBySlot: Record<string, { id: string; name: string }[]> = {};
  /** Noch nicht angefragte Schichten je Person in der ganzen Veranstaltung */
  const unsentByVolunteer: Record<string, number> = {};
  if (canWrite) {
    const unsent = await prisma.assignment.groupBy({
      by: ["volunteerId"],
      where: {
        volunteerId: { not: null },
        status: AssignmentStatus.DRAFT,
        inviteSentAt: null,
        shiftSlot: { shift: { task: { area: { eventDay: { eventId: params.id } } } } },
      },
      _count: { _all: true },
    });
    for (const u of unsent) if (u.volunteerId) unsentByVolunteer[u.volunteerId] = u._count._all;

    const inDay = { shift: { task: { area: { eventDayId } } } };
    const volunteer = { select: { fullName: true } };
    const [invites, options, asked] = await Promise.all([
      prisma.slotCompetingInvite.findMany({
        where: { status: CompetingInviteStatus.DECLINED, shiftSlot: inDay },
        select: { shiftSlotId: true, volunteer },
      }),
      prisma.offerBundleOption.findMany({
        where: { bundle: { status: OfferBundleStatus.CANCELLED }, shiftSlot: inDay },
        select: { shiftSlotId: true, bundle: { select: { volunteer } } },
      }),
      prisma.slotCompetingInvite.findMany({
        where: { ...openGroupInvites(), shiftSlot: inDay },
        orderBy: { volunteer: { lastName: "asc" } },
        select: { shiftSlotId: true, volunteerId: true, volunteer },
      }),
    ]);
    for (const a of asked) (askedBySlot[a.shiftSlotId] ??= []).push({ id: a.volunteerId, name: a.volunteer.fullName });
    const declined = [
      ...invites.map((i) => ({ slotId: i.shiftSlotId, name: i.volunteer.fullName })),
      ...options.map((o) => ({ slotId: o.shiftSlotId, name: o.bundle.volunteer.fullName })),
    ];
    for (const { slotId, name } of declined) {
      const names = (declinedBySlot[slotId] ??= []);
      if (!names.includes(name)) names.push(name);
    }
  }

  const taskNames = day.areas.flatMap((a) => a.tasks.map((t) => ({ id: t.id, name: t.name })));
  const planning = canWrite ? await loadPlanningInfo(eventDayId, taskNames) : null;

  const found = canWrite ? await loadProposal(eventDayId) : null;
  const proposal = found && { id: found.id, source: found.source, note: found.note, count: found.count };

  return NextResponse.json({ day, roster, declinedBySlot, askedBySlot, unsentByVolunteer, planning, proposal });
}
