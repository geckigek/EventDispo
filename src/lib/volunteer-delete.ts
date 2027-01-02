import { AssignmentStatus } from "@prisma/client";
import { anonymizeActivity } from "@/lib/activity-log";
import { byName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";

export type DeleteVolunteersResult =
  | { status: "deleted"; count: number }
  /** Personen mit Schichten ab heute; zum Löschen ist eine Bestätigung nötig. */
  | { status: "confirm"; affected: { name: string; shifts: number }[] };

/**
 * Löscht Helfer samt Anfragen und Einladungen. Ihre Plätze werden wieder frei, ein verknüpftes
 * Benutzerkonto bleibt bestehen.
 */
export async function deleteVolunteers(ids: string[], confirmed: boolean): Promise<DeleteVolunteersResult> {
  // Event-Tage sind reine Datumswerte (Mitternacht UTC).
  const today = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date()));

  return prisma.$transaction(async (tx) => {
    // Sperre, damit währenddessen niemand eine der Personen neu einteilt.
    await tx.$queryRaw`SELECT "id" FROM "Volunteer" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
    if (!confirmed) {
      const busy = await tx.volunteer.findMany({
        where: {
          id: { in: ids },
          assignments: { some: { shiftSlot: { shift: { task: { area: { eventDay: { date: { gte: today } } } } } } } },
        },
        orderBy: byName,
        select: {
          fullName: true,
          assignments: {
            where: { shiftSlot: { shift: { task: { area: { eventDay: { date: { gte: today } } } } } } },
            select: { id: true },
          },
        },
      });
      if (busy.length > 0) {
        return { status: "confirm", affected: busy.map((v) => ({ name: v.fullName, shifts: v.assignments.length })) };
      }
    }
    // Beim Löschen würde nur die Person entfernt und der Platz bliebe z. B. „zugesagt“.
    await tx.assignment.updateMany({
      where: { volunteerId: { in: ids } },
      data: { volunteerId: null, status: AssignmentStatus.DRAFT, inviteSentAt: null },
    });
    await anonymizeActivity(tx, ids);
    const { count } = await tx.volunteer.deleteMany({ where: { id: { in: ids } } });
    return { status: "deleted", count };
  });
}
