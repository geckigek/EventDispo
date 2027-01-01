import { CompetingInviteStatus, DayDispositionKind, EventLifecycleStatus, OfferBundleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { todayDate } from "@/lib/station-history";

/** Seiten, auf denen man absagen kann, mit dem Token aus der jeweiligen E-Mail. */
export const AVAILABILITY_KINDS = ["anfrage", "einladung", "vorschlag", "absage"] as const;
export type AvailabilityKind = (typeof AVAILABILITY_KINDS)[number];

const slotEvent = {
  shiftSlot: { select: { shift: { select: { task: { select: { area: { select: { eventDay: { select: { eventId: true } } } } } } } } } },
} as const;

/** Person und Veranstaltung zu einem Link, aber nur, wenn darüber abgesagt wurde. */
async function findDecliner(kind: AvailabilityKind, token: string) {
  if (kind === "vorschlag") {
    return prisma.offerBundle.findFirst({
      where: { token, status: OfferBundleStatus.CANCELLED },
      select: { eventId: true, volunteerId: true },
    });
  }
  if (kind === "absage") {
    const link = await prisma.assignmentCancelLink.findFirst({
      where: { token, cancelledAt: { not: null } },
      select: { volunteerId: true, assignment: { select: slotEvent } },
    });
    return (
      link && {
        volunteerId: link.volunteerId,
        eventId: link.assignment.shiftSlot.shift.task.area.eventDay.eventId,
      }
    );
  }
  const invite = await prisma.slotCompetingInvite.findFirst({
    where: {
      ...(kind === "anfrage" ? { batchToken: token } : { token }),
      status: CompetingInviteStatus.DECLINED,
    },
    select: { volunteerId: true, ...slotEvent },
  });
  return invite && { volunteerId: invite.volunteerId, eventId: invite.shiftSlot.shift.task.area.eventDay.eventId };
}

/** Kommende Tage der Veranstaltung samt bisheriger Angaben; null, wenn der Link nicht (mehr) passt. */
export async function loadAvailabilityLink(kind: AvailabilityKind, token: string) {
  const decliner = await findDecliner(kind, token);
  if (!decliner) return null;
  const { eventId, volunteerId } = decliner;
  const [volunteer, days] = await Promise.all([
    prisma.volunteer.findUnique({ where: { id: volunteerId }, select: { fullName: true } }),
    prisma.eventDay.findMany({
      where: {
        eventId,
        date: { gte: todayDate() },
        kind: { not: DayDispositionKind.NO_DISPO },
        event: { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } },
      },
      orderBy: { date: "asc" },
      select: { id: true, date: true, availabilities: { where: { volunteerId } } },
    }),
  ]);
  if (!volunteer) return null;
  return { eventId, volunteerId, volunteerName: volunteer.fullName, days };
}
