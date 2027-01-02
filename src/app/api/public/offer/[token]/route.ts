import { NextResponse } from "next/server";
import { z } from "zod";
import { AssignmentStatus, OfferBundleStatus } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { notifyHelperAccepted, notifyHelperDeclined } from "@/lib/notifications";
import { sendShiftConfirmation } from "@/lib/shift-confirmation";
import { mailPlannerDeclined } from "@/lib/shift-mails";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";

type Params = { params: Promise<{ token: string }> };

export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const bundle = await prisma.offerBundle.findUnique({
    where: { token: params.token },
    include: {
      volunteer: true,
      event: true,
      options: {
        include: {
          shiftSlot: {
            include: {
              assignment: true,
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
          },
        },
      },
    },
  });

  if (!bundle) {
    return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
  }

  const expired = bundle.expiresAt && bundle.expiresAt < new Date();

  const options = bundle.options.map((o) => {
    const s = o.shiftSlot;
    const taken =
      s.isClosed ||
      (!!s.assignment?.volunteerId && s.assignment.volunteerId !== bundle.volunteerId) ||
      (!!s.assignment?.volunteerId &&
        s.assignment.volunteerId === bundle.volunteerId &&
        s.assignment.status === AssignmentStatus.CONFIRMED);
    return {
      shiftSlotId: s.id,
      slot: slotDetails(s),
      stillAvailable: !taken && bundle.status === OfferBundleStatus.OPEN && !expired,
    };
  });

  return NextResponse.json({
    eventName: bundle.event.name,
    volunteerName: bundle.volunteer.fullName,
    status: bundle.status,
    expired,
    options,
    resolved: bundle.status !== OfferBundleStatus.OPEN,
  });
}

const postSchema = z.union([
  z.object({ decision: z.literal("decline") }),
  z.object({ shiftSlotId: z.string().min(1) }),
]);

export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const json = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }
  const answer = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const bundle = await tx.offerBundle.findUnique({
        where: { token: params.token },
        include: { options: true, volunteer: true },
      });

      if (!bundle || bundle.status !== OfferBundleStatus.OPEN) {
        return { error: "Diese Schichtwahl ist nicht mehr aktiv.", code: 410 as const };
      }
      if (bundle.expiresAt && bundle.expiresAt < new Date()) {
        return { error: "Der Link ist abgelaufen.", code: 410 as const };
      }

      if ("decision" in answer) {
        const { count } = await tx.offerBundle.updateMany({
          where: { id: bundle.id, status: OfferBundleStatus.OPEN },
          data: { status: OfferBundleStatus.CANCELLED },
        });
        return count > 0
          ? { ok: true as const }
          : { error: "Diese Schichtwahl ist nicht mehr aktiv.", code: 410 as const };
      }

      const allowed = bundle.options.some((o) => o.shiftSlotId === answer.shiftSlotId);
      if (!allowed) {
        return { error: "Diese Option gehört nicht zu diesem Vorschlag.", code: 400 as const };
      }

      const slot = await tx.shiftSlot.findUnique({
        where: { id: answer.shiftSlotId },
        include: { assignment: true },
      });
      if (!slot || slot.isClosed) {
        return { error: "Dieser Platz ist nicht mehr verfügbar.", code: 409 as const };
      }

      const a = slot.assignment;
      if (a?.volunteerId && a.volunteerId !== bundle.volunteerId) {
        return { error: "Dieser Platz wurde bereits vergeben.", code: 409 as const };
      }

      await tx.assignment.upsert({
        where: { shiftSlotId: slot.id },
        create: {
          shiftSlotId: slot.id,
          volunteerId: bundle.volunteerId,
          status: AssignmentStatus.CONFIRMED,
        },
        update: {
          volunteerId: bundle.volunteerId,
          status: AssignmentStatus.CONFIRMED,
        },
      });

      await tx.offerBundle.update({
        where: { id: bundle.id },
        data: { status: OfferBundleStatus.RESOLVED },
      });

      return { ok: true as const };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.code });
    }
    if ("decision" in answer) {
      const bundle = await prisma.offerBundle.findUnique({
        where: { token: params.token },
        include: {
          volunteer: true,
          options: {
            include: {
              shiftSlot: {
                include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
              },
            },
          },
        },
      });
      if (bundle) {
        const slots = bundle.options.map((o) => o.shiftSlot).sort(compareSlotsByTime);
        const shifts = slots.map(slotDetails);
        await logActivity({
          action: "shift.declined",
          actor: { volunteer: bundle.volunteer },
          eventId: bundle.eventId,
          person: bundle.volunteer,
          slots,
        });
        await notifyHelperDeclined(bundle.eventId, bundle.volunteer.fullName, shifts);
        await mailPlannerDeclined(bundle.eventId, bundle.volunteer.fullName, shifts);
      }
    } else {
      const bundle = await prisma.offerBundle.findUnique({ where: { token: params.token }, include: { volunteer: true } });
      if (bundle) {
        await logActivity({
          action: "shift.accepted",
          actor: { volunteer: bundle.volunteer },
          eventId: bundle.eventId,
          person: bundle.volunteer,
          slotIds: [answer.shiftSlotId],
        });
      }
      await notifyHelperAccepted([answer.shiftSlotId]);
      await sendShiftConfirmation([answer.shiftSlotId]);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Speichern fehlgeschlagen" }, { status: 500 });
  }
}
