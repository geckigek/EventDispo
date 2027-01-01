import { AssignmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { stationKey } from "@/lib/stations";

/** Heutiger Event-Tag als reiner Datumswert (Mitternacht UTC). */
export function todayDate(): Date {
  return new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date()));
}

export type PastShift = { volunteerId: string; key: string; label: string; date: Date };

/** Zugesagte Schichten an vergangenen Tagen, neueste zuerst. */
export async function loadPastShifts(volunteerId?: string): Promise<PastShift[]> {
  const rows = await prisma.assignment.findMany({
    where: {
      status: AssignmentStatus.CONFIRMED,
      volunteerId: volunteerId ?? { not: null },
      shiftSlot: { shift: { task: { area: { eventDay: { date: { lt: todayDate() } } } } } },
    },
    select: {
      volunteerId: true,
      shiftSlot: {
        select: {
          shift: {
            select: { task: { select: { name: true, area: { select: { eventDay: { select: { date: true } } } } } } },
          },
        },
      },
    },
  });
  return rows
    .flatMap((r) => {
      const { task } = r.shiftSlot.shift;
      return r.volunteerId
        ? [{ volunteerId: r.volunteerId, key: stationKey(task.name), label: task.name, date: task.area.eventDay.date }]
        : [];
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
