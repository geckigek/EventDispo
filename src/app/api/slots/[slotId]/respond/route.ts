import { NextResponse } from "next/server";
import { z } from "zod";
import { AssignmentStatus, EventLifecycleStatus } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { acceptInvite, releaseOwnSlot } from "@/lib/invite-answer";
import { notifyOpenOfferBundles } from "@/lib/notify-open-bundles";
import { notifyHelperAccepted } from "@/lib/notifications";
import { sendShiftConfirmation } from "@/lib/shift-confirmation";
import { handleDecline } from "@/lib/replacement";
import { loadSlotWithEvent } from "@/lib/slot-context";

const postSchema = z.object({ decision: z.enum(["accept", "decline"]) });

type Params = { params: Promise<{ slotId: string }> };

/** Angemeldete Helfer beantworten Anfragen oder sagen die eigene Schicht ab. */
export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const [volunteer, slot] = await Promise.all([
    prisma.volunteer.findUnique({ where: { userId: session.user.userId } }),
    loadSlotWithEvent(params.slotId),
  ]);
  const a = slot?.assignment;
  if (!volunteer || !slot || !a || a.volunteerId !== volunteer.id) {
    return NextResponse.json({ error: "Das ist nicht deine Schicht." }, { status: 404 });
  }
  const { event, eventId } = slot.shift.task.area.eventDay;
  if (event.lifecycleStatus === EventLifecycleStatus.EVENT_COMPLETED) {
    return NextResponse.json({ error: "Die Veranstaltung ist bereits abgeschlossen." }, { status: 400 });
  }

  const inviteKey = { shiftSlotId_volunteerId: { shiftSlotId: slot.id, volunteerId: volunteer.id } };
  const invited = a.status === AssignmentStatus.DRAFT && a.inviteSentAt !== null;

  if (parsed.data.decision === "accept") {
    if (!invited) {
      return NextResponse.json({ error: "Für diese Schicht gibt es keine offene Anfrage." }, { status: 409 });
    }
    // Die Ablauffrist gilt nur für den Link aus der E-Mail.
    const result = await prisma.$transaction((tx) => acceptInvite(tx, inviteKey, { ignoreExpiry: true }));
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.code });
    }
    await logActivity({ action: "shift.accepted", eventId, person: volunteer, slots: [slot] });
    await notifyHelperAccepted([slot.id]);
    await sendShiftConfirmation([slot.id]);
    for (const id of result.supersededVolunteerIds) {
      await notifyOpenOfferBundles(id);
    }
    return NextResponse.json({ ok: true });
  }

  const withdrawing = a.status === AssignmentStatus.RESERVED_SELF;
  if (!withdrawing && !invited && a.status !== AssignmentStatus.CONFIRMED) {
    return NextResponse.json({ error: "Diese Schicht kann nicht abgesagt werden." }, { status: 409 });
  }

  const own = { id: a.id, shiftSlotId: slot.id, volunteerId: volunteer.id, status: a.status };
  const freed = await prisma.$transaction((tx) => releaseOwnSlot(tx, own));
  if (!freed) {
    return NextResponse.json({ error: "Die Schicht wurde inzwischen geändert." }, { status: 409 });
  }

  await logActivity({
    action: withdrawing ? "shift.request_withdrawn" : "shift.declined",
    eventId,
    person: volunteer,
    slots: [slot],
  });

  // Eine noch unbeantwortete eigene Anfrage zurückzuziehen ist keine Absage.
  if (!withdrawing) {
    handleDecline(eventId, volunteer.fullName, [slot]);
  }
  return NextResponse.json({ ok: true });
}
