import { NextResponse } from "next/server";
import { z } from "zod";
import { AssignmentStatus, CompetingInviteStatus, SelfSignupStatus } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { notifyVolunteer } from "@/lib/notifications";
import { mailHelperRejected } from "@/lib/shift-mails";
import { slotDetails } from "@/lib/slot-context";
import { checkStationAge } from "@/lib/station-age";
import { volunteerHasTimeOverlapOnEventDay } from "@/lib/volunteer-shift-overlap";

const patchSchema = z.object({
  volunteerId: z.string().min(1).nullable(),
  note: z.string().max(500).nullable().optional(),
  /** Trotz unbekanntem Alter auf einer Station mit Altersgrenze einteilen */
  ageConfirmed: z.boolean().optional(),
});

type Params = { params: Promise<{ slotId: string }> };

export async function PATCH(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const slot = await prisma.shiftSlot.findUnique({
    where: { id: params.slotId },
    include: {
      shift: {
        include: {
          task: {
            include: {
              area: { include: { eventDay: true } },
            },
          },
        },
      },
    },
  });

  if (!slot) {
    return NextResponse.json({ error: "Slot nicht gefunden" }, { status: 404 });
  }

  const eventId = slot.shift.task.area.eventDay.eventId;
  const writable = await getWritableEvent(session.user, eventId);
  if (!writable) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const eventDayId = slot.shift.task.area.eventDay.id;
  const targetShift = slot.shift;

  const prevAssignment = await prisma.assignment.findUnique({ where: { shiftSlotId: slot.id } });
  const nextVid = parsed.data.volunteerId;
  const prevVid = prevAssignment?.volunteerId ?? null;
  const resetInviteFlag = nextVid === null || nextVid !== prevVid;

  if (parsed.data.volunteerId) {
    const vol = await prisma.volunteer.findUnique({ where: { id: parsed.data.volunteerId } });
    if (!vol) {
      return NextResponse.json({ error: "Unbekannte Person (nicht im Helfer-Pool)" }, { status: 400 });
    }

    const overlaps = await volunteerHasTimeOverlapOnEventDay(
      parsed.data.volunteerId,
      eventDayId,
      slot.id,
      targetShift.startTime,
      targetShift.endTime,
    );
    if (overlaps) {
      return NextResponse.json(
        {
          error:
            "Diese Person ist zu dieser Zeit bereits einer anderen Schicht auf diesem Tag zugeordnet (Zeitüberschneidung).",
        },
        { status: 409 },
      );
    }

    if (nextVid !== prevVid) {
      const ageError = await checkStationAge([vol], [targetShift.task.name], parsed.data.ageConfirmed);
      if (ageError) return ageError;
    }
  }

  const assignment = await prisma.assignment.upsert({
    where: { shiftSlotId: slot.id },
    create: {
      shiftSlotId: slot.id,
      volunteerId: parsed.data.volunteerId,
      status: AssignmentStatus.DRAFT,
      note: parsed.data.note ?? null,
      inviteSentAt: null,
    },
    update: {
      volunteerId: parsed.data.volunteerId,
      note: parsed.data.note === undefined ? undefined : parsed.data.note,
      status: AssignmentStatus.DRAFT,
      ...(resetInviteFlag ? { inviteSentAt: null } : {}),
    },
    include: { volunteer: true },
  });

  if (prevVid && prevVid !== nextVid) {
    // Antwort-Link der bisherigen Person ungültig machen, sonst könnte sie den Platz noch zusagen.
    await prisma.slotCompetingInvite.updateMany({
      where: {
        shiftSlotId: slot.id,
        volunteerId: prevVid,
        batchToken: { not: null },
        status: CompetingInviteStatus.PENDING,
      },
      data: { status: CompetingInviteStatus.SUPERSEDED },
    });

    // Eine offene Selbstanmeldung zu entfernen ist eine Ablehnung.
    const { count } = await prisma.selfSignupRequest.updateMany({
      where: { shiftSlotId: slot.id, volunteerId: prevVid, status: SelfSignupStatus.PENDING },
      data: { status: SelfSignupStatus.REJECTED },
    });
    const volunteer = await prisma.volunteer.findUnique({ where: { id: prevVid } });
    await logActivity({
      action: count > 0 ? "shift.request_rejected" : "shift.unassigned",
      eventId,
      person: volunteer,
      slots: [slot],
    });
    if (count > 0) {
      if (volunteer) {
        await notifyVolunteer(volunteer, eventId, "SHIFT_REJECTED", [slotDetails(slot)]);
        await mailHelperRejected(volunteer, writable, [slotDetails(slot)]);
      }
    }
  }

  const resetConfirmation = nextVid === prevVid && prevAssignment?.status === AssignmentStatus.CONFIRMED;
  if (nextVid && (nextVid !== prevVid || resetConfirmation)) {
    await logActivity({
      action: "shift.assigned",
      eventId,
      person: assignment.volunteer,
      slots: [slot],
      details: resetConfirmation ? "Zusage zurückgesetzt" : null,
    });
  }

  return NextResponse.json({ assignment });
}
