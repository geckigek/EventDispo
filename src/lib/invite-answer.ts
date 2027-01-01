import { AssignmentStatus, CompetingInviteStatus, SelfSignupStatus, type Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;
type Failure = { error: string; code: 404 | 409 | 410 };

const CLOSED: Failure = { error: "Diese Einladung ist nicht mehr gültig.", code: 410 };
const EXPIRED: Failure = { error: "Der Link ist abgelaufen.", code: 410 };

/** Zusage: trägt die Person fest ein und schließt offene Einladungen anderer für denselben Platz. */
export async function acceptInvite(
  tx: Tx,
  where: Prisma.SlotCompetingInviteWhereUniqueInput,
  { ignoreExpiry = false } = {},
): Promise<Failure | { shiftSlotId: string; supersededVolunteerIds: string[] }> {
  const invite = await tx.slotCompetingInvite.findUnique({
    where,
    include: { shiftSlot: { include: { assignment: true } } },
  });
  if (!invite) return { error: "Link ungültig", code: 404 };
  if (invite.status !== CompetingInviteStatus.PENDING) return CLOSED;
  if (!ignoreExpiry && invite.expiresAt && invite.expiresAt < new Date()) return EXPIRED;

  const a = invite.shiftSlot.assignment;
  if (a?.volunteerId && a.volunteerId !== invite.volunteerId) {
    await tx.slotCompetingInvite.update({
      where: { id: invite.id },
      data: { status: CompetingInviteStatus.SUPERSEDED },
    });
    return { error: "Der Platz ist bereits vergeben.", code: 409 };
  }

  const confirmed = { volunteerId: invite.volunteerId, status: AssignmentStatus.CONFIRMED };
  await tx.assignment.upsert({
    where: { shiftSlotId: invite.shiftSlotId },
    create: { shiftSlotId: invite.shiftSlotId, ...confirmed },
    update: confirmed,
  });
  await tx.slotCompetingInvite.update({
    where: { id: invite.id },
    data: { status: CompetingInviteStatus.ACCEPTED },
  });

  const others = {
    shiftSlotId: invite.shiftSlotId,
    id: { not: invite.id },
    status: CompetingInviteStatus.PENDING,
  };
  const superseded = await tx.slotCompetingInvite.findMany({ where: others, select: { volunteerId: true } });
  await tx.slotCompetingInvite.updateMany({ where: others, data: { status: CompetingInviteStatus.SUPERSEDED } });
  return { shiftSlotId: invite.shiftSlotId, supersededVolunteerIds: superseded.map((s) => s.volunteerId) };
}

/**
 * Mündliche Zusage, von der Planung eingetragen. Offene Einladungen für den Platz werden geschlossen.
 * Gibt die Personen zurück, deren Einladung dadurch entfällt; null, wenn der Platz inzwischen geändert wurde.
 */
export async function confirmForVolunteer(tx: Tx, shiftSlotId: string, volunteerId: string): Promise<string[] | null> {
  const { count } = await tx.assignment.updateMany({
    where: { shiftSlotId, volunteerId, status: AssignmentStatus.DRAFT },
    data: { status: AssignmentStatus.CONFIRMED },
  });
  if (count === 0) return null;
  await tx.slotCompetingInvite.updateMany({
    where: { shiftSlotId, volunteerId },
    data: { status: CompetingInviteStatus.ACCEPTED },
  });
  const others = { shiftSlotId, volunteerId: { not: volunteerId }, status: CompetingInviteStatus.PENDING };
  const superseded = await tx.slotCompetingInvite.findMany({ where: others, select: { volunteerId: true } });
  await tx.slotCompetingInvite.updateMany({ where: others, data: { status: CompetingInviteStatus.SUPERSEDED } });
  return superseded.map((s) => s.volunteerId);
}

/** Absage einer offenen Einladung; gibt einen vorgemerkten Platz wieder frei. */
export async function declineInvite(
  tx: Tx,
  where: Prisma.SlotCompetingInviteWhereUniqueInput,
): Promise<Failure | { shiftSlotId: string }> {
  const invite = await tx.slotCompetingInvite.findUnique({ where });
  if (!invite) return { error: "Link ungültig", code: 404 };
  if (invite.expiresAt && invite.expiresAt < new Date()) return EXPIRED;
  // Nur offene Einladungen, damit eine gleichzeitige Zusage nicht überschrieben wird.
  const { count } = await tx.slotCompetingInvite.updateMany({
    where: { id: invite.id, status: CompetingInviteStatus.PENDING },
    data: { status: CompetingInviteStatus.DECLINED },
  });
  if (count === 0) return CLOSED;

  await tx.assignment.updateMany({
    where: {
      shiftSlotId: invite.shiftSlotId,
      volunteerId: invite.volunteerId,
      status: AssignmentStatus.DRAFT,
    },
    data: { volunteerId: null, inviteSentAt: null },
  });
  return { shiftSlotId: invite.shiftSlotId };
}

/**
 * Gibt den eigenen Platz wieder frei: Absage oder Rückzug einer noch offenen Selbstanmeldung.
 * false, wenn die Einteilung inzwischen geändert wurde.
 */
export async function releaseOwnSlot(
  tx: Tx,
  a: { id: string; shiftSlotId: string; volunteerId: string; status: AssignmentStatus },
): Promise<boolean> {
  const { shiftSlotId, volunteerId } = a;
  const { count } = await tx.assignment.updateMany({
    where: { id: a.id, volunteerId, status: a.status },
    data: { volunteerId: null, status: AssignmentStatus.DRAFT, inviteSentAt: null },
  });
  if (count === 0) return false;
  if (a.status === AssignmentStatus.RESERVED_SELF) {
    await tx.selfSignupRequest.deleteMany({ where: { shiftSlotId, volunteerId } });
    return true;
  }
  await tx.selfSignupRequest.updateMany({
    where: { shiftSlotId, volunteerId },
    data: { status: SelfSignupStatus.REJECTED },
  });
  // Als Absage festhalten, damit die Planung sie im Schichtplan sieht.
  await tx.slotCompetingInvite.upsert({
    where: { shiftSlotId_volunteerId: { shiftSlotId, volunteerId } },
    create: { shiftSlotId, volunteerId, status: CompetingInviteStatus.DECLINED },
    update: { status: CompetingInviteStatus.DECLINED },
  });
  return true;
}
