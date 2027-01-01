import { AssignmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { shiftTimesOverlap } from "@/lib/shift-time-overlap";

const IGNORED_OVERLAP: AssignmentStatus[] = [AssignmentStatus.DECLINED, AssignmentStatus.SUPERSEDED];

/**
 * Prüft, ob die Person auf demselben Event-Tag bereits eine (andere) Schicht hat,
 * deren Zeitfenster sich mit dem Ziel-Schichtfenster überschneidet.
 */
export async function volunteerHasTimeOverlapOnEventDay(
  volunteerId: string,
  eventDayId: string,
  excludeShiftSlotId: string,
  targetStartTime: string,
  targetEndTime: string | null,
): Promise<boolean> {
  const rows = await prisma.assignment.findMany({
    where: {
      volunteerId,
      status: { notIn: IGNORED_OVERLAP },
      shiftSlot: {
        id: { not: excludeShiftSlotId },
        shift: {
          task: {
            area: { eventDayId },
          },
        },
      },
    },
    include: {
      shiftSlot: {
        select: {
          shift: { select: { startTime: true, endTime: true } },
        },
      },
    },
  });

  for (const r of rows) {
    const sh = r.shiftSlot.shift;
    if (shiftTimesOverlap(targetStartTime, targetEndTime, sh.startTime, sh.endTime)) {
      return true;
    }
  }
  return false;
}
