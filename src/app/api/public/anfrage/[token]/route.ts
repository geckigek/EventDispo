import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { acceptInvite, declineInvite } from "@/lib/invite-answer";
import { notifyOpenOfferBundles } from "@/lib/notify-open-bundles";
import { notifyHelperAccepted } from "@/lib/notifications";
import { sendShiftConfirmation } from "@/lib/shift-confirmation";
import { handleDecline } from "@/lib/replacement";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";

type Params = { params: Promise<{ token: string }> };

async function loadBatch(batchToken: string) {
  const invites = await prisma.slotCompetingInvite.findMany({
    where: { batchToken },
    include: {
      volunteer: true,
      shiftSlot: {
        include: {
          shift: {
            include: { task: { include: { area: { include: { eventDay: { include: { event: true } } } } } } },
          },
        },
      },
    },
  });
  return invites.sort((a, b) => compareSlotsByTime(a.shiftSlot, b.shiftSlot));
}

export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const invites = await loadBatch(params.token);
  if (invites.length === 0) {
    return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
  }
  const first = invites[0];
  return NextResponse.json({
    eventName: first.shiftSlot.shift.task.area.eventDay.event.name,
    volunteerName: first.volunteer.fullName,
    expired: !!first.expiresAt && first.expiresAt < new Date(),
    shifts: invites.map((i) => ({ id: i.id, status: i.status, slot: slotDetails(i.shiftSlot) })),
  });
}

const postSchema = z.object({
  answers: z
    .array(z.object({ id: z.string().min(1), decision: z.enum(["accept", "decline"]) }))
    .min(1)
    .max(200),
});

/** Jede Schicht wird einzeln gespeichert: Ist ein Platz schon weg, gelten die übrigen Antworten trotzdem. */
export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const invites = await loadBatch(params.token);
  const decisions = new Map(parsed.data.answers.map((a) => [a.id, a.decision]));
  const answered = invites.filter((i) => decisions.has(i.id));
  if (answered.length === 0 || answered.length !== decisions.size) {
    return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
  }

  const errors: string[] = [];
  const declined: typeof invites = [];
  const confirmedSlotIds: string[] = [];
  const superseded = new Set<string>();
  for (const invite of answered) {
    const where = { id: invite.id };
    try {
      if (decisions.get(invite.id) === "decline") {
        const r = await prisma.$transaction((tx) => declineInvite(tx, where));
        if ("error" in r) errors.push(r.error);
        else declined.push(invite);
      } else {
        const r = await prisma.$transaction((tx) => acceptInvite(tx, where));
        if ("error" in r) errors.push(r.error);
        else {
          confirmedSlotIds.push(r.shiftSlotId);
          r.supersededVolunteerIds.forEach((id) => superseded.add(id));
        }
      }
    } catch {
      errors.push("Speichern fehlgeschlagen");
    }
  }

  const { volunteer } = answered[0];
  const { eventId } = answered[0].shiftSlot.shift.task.area.eventDay;
  const confirmed = answered.map((i) => i.shiftSlot).filter((s) => confirmedSlotIds.includes(s.id));
  const entry = { actor: { volunteer }, eventId, person: volunteer };
  await logActivity({ ...entry, action: "shift.accepted", slots: confirmed });
  await logActivity({ ...entry, action: "shift.declined", slots: declined.map((i) => i.shiftSlot) });
  await notifyHelperAccepted(confirmedSlotIds);
  await sendShiftConfirmation(confirmedSlotIds);
  if (declined.length > 0) {
    handleDecline(
      declined[0].shiftSlot.shift.task.area.eventDay.eventId,
      declined[0].volunteer.fullName,
      declined.map((i) => i.shiftSlot),
    );
  }
  for (const id of Array.from(superseded)) {
    await notifyOpenOfferBundles(id);
  }

  if (errors.length === answered.length) {
    return NextResponse.json({ error: errors[0] }, { status: 409 });
  }
  return NextResponse.json({ ok: true, failed: errors.length });
}
