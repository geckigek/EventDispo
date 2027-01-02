import { NextResponse } from "next/server";
import { AssignmentStatus } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { findUnsentShifts, sendShiftRequest } from "@/lib/shift-request";
import { checkStationAge } from "@/lib/station-age";

type Params = { params: Promise<{ slotId: string }> };

export async function POST(_req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const slot = await prisma.shiftSlot.findUnique({
    where: { id: params.slotId },
    include: {
      assignment: { include: { volunteer: true } },
      shift: {
        include: {
          task: {
            include: {
              area: { include: { eventDay: { include: { event: true } } } },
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

  const a = slot.assignment;
  if (!a?.volunteerId || !a.volunteer) {
    return NextResponse.json({ error: "Keine Person zugewiesen." }, { status: 400 });
  }
  if (a.status !== AssignmentStatus.DRAFT) {
    return NextResponse.json({ error: "Nur bei Entwurfs-Zuweisung möglich." }, { status: 400 });
  }
  if (a.inviteSentAt) {
    return NextResponse.json({ error: "Anfrage wurde bereits per E-Mail gesendet." }, { status: 400 });
  }

  const volunteer = a.volunteer;
  const eventName = slot.shift.task.area.eventDay.event.name;

  // Alle noch nicht angefragten Schichten der Person in dieser Veranstaltung kommen in dieselbe Mail.
  const slots = await findUnsentShifts(eventId, volunteer.id);

  // Ein unbekanntes Alter wurde schon beim Einteilen bestätigt.
  const ageError = await checkStationAge([volunteer], slots.map((s) => s.shift.task.name), true);
  if (ageError) return ageError;

  let mailResult: { ok: boolean; skipped?: boolean };
  try {
    mailResult = await sendShiftRequest(volunteer, eventName, slots);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "E-Mail konnte nicht gesendet werden.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  await logActivity({ action: "shift.request_sent", eventId, person: volunteer, slots });

  return NextResponse.json({ ok: true, requested: slots.length, emailSkipped: mailResult.skipped === true });
}
