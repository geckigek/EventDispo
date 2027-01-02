import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { acceptInvite, declineInvite } from "@/lib/invite-answer";
import { notifyHelperAccepted } from "@/lib/notifications";
import { sendShiftConfirmation } from "@/lib/shift-confirmation";
import { handleDecline } from "@/lib/replacement";
import { loadSlotWithEvent, slotDetails } from "@/lib/slot-context";
import { notifyOpenOfferBundles } from "@/lib/notify-open-bundles";

type Params = { params: Promise<{ token: string }> };

export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const invite = await prisma.slotCompetingInvite.findUnique({
    where: { token: params.token },
    include: {
      volunteer: true,
      shiftSlot: {
        include: {
          assignment: true,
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
      },
    },
  });

  if (!invite) {
    return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
  }

  const expired = invite.expiresAt && invite.expiresAt < new Date();
  const eventName = invite.shiftSlot.shift.task.area.eventDay.event.name;

  return NextResponse.json({
    eventName,
    volunteerName: invite.volunteer.fullName,
    slot: slotDetails(invite.shiftSlot),
    // Bei einer Einzelanfrage ist der Platz bereits für diese Person vorgemerkt.
    competing: invite.shiftSlot.assignment?.volunteerId !== invite.volunteerId,
    status: invite.status,
    expired,
  });
}

const postSchema = z.object({ decision: z.enum(["accept", "decline"]) });

export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }
  const where = { token: params.token };

  try {
    if (parsed.data.decision === "decline") {
      const result = await prisma.$transaction((tx) => declineInvite(tx, where));
      if ("error" in result) {
        return NextResponse.json({ error: result.error }, { status: result.code });
      }
      const invite = await prisma.slotCompetingInvite.findUnique({ where, include: { volunteer: true } });
      const slot = await loadSlotWithEvent(result.shiftSlotId);
      if (invite && slot) {
        await logActivity({
          action: "shift.declined",
          actor: { volunteer: invite.volunteer },
          eventId: slot.shift.task.area.eventDay.eventId,
          person: invite.volunteer,
          slots: [slot],
        });
        handleDecline(slot.shift.task.area.eventDay.eventId, invite.volunteer.fullName, [slot]);
      }
      return NextResponse.json({ ok: true });
    }

    const result = await prisma.$transaction((tx) => acceptInvite(tx, where));
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.code });
    }
    const accepted = await prisma.slotCompetingInvite.findUnique({
      where,
      select: {
        volunteer: true,
        shiftSlot: { select: { shift: { select: { task: { select: { area: { select: { eventDay: true } } } } } } } },
      },
    });
    if (accepted) {
      await logActivity({
        action: "shift.accepted",
        actor: { volunteer: accepted.volunteer },
        eventId: accepted.shiftSlot.shift.task.area.eventDay.eventId,
        person: accepted.volunteer,
        slotIds: [result.shiftSlotId],
      });
    }
    await notifyHelperAccepted([result.shiftSlotId]);
    await sendShiftConfirmation([result.shiftSlotId]);
    for (const vid of result.supersededVolunteerIds) {
      await notifyOpenOfferBundles(vid);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Speichern fehlgeschlagen" }, { status: 500 });
  }
}
