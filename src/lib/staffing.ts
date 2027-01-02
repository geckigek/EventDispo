import { AssignmentStatus, DayDispositionKind, type Prisma } from "@prisma/client";
import { GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME } from "@/lib/general-signup-layout";
import { prisma } from "@/lib/prisma";

/** Anzahl der Plätze, ohne geschlossene und ohne allgemeinen Auf- und Abbau */
export type Staffing = { total: number; planned: number; confirmed: number };
export type DayStaffing = Staffing & { eventId: string; eventDayId: string; date: Date };

/** Besetzung je Tag, nach Datum sortiert. Tage ohne Plätze fehlen. */
export async function loadDayStaffing(eventWhere: Prisma.EventWhereInput): Promise<DayStaffing[]> {
  const slots = await prisma.shiftSlot.findMany({
    where: {
      isClosed: false,
      shift: {
        task: {
          area: {
            name: { notIn: [GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME] },
            eventDay: { kind: { not: DayDispositionKind.NO_DISPO }, event: eventWhere },
          },
        },
      },
    },
    select: {
      assignment: { select: { volunteerId: true, status: true } },
      shift: {
        select: {
          task: { select: { area: { select: { eventDay: { select: { id: true, eventId: true, date: true } } } } } },
        },
      },
    },
  });

  const days = new Map<string, DayStaffing>();
  for (const { assignment, shift } of slots) {
    const { id, eventId, date } = shift.task.area.eventDay;
    const day = days.get(id) ?? { eventId, eventDayId: id, date, total: 0, planned: 0, confirmed: 0 };
    days.set(id, day);
    day.total += 1;
    if (!assignment?.volunteerId) continue;
    if (assignment.status === AssignmentStatus.CONFIRMED) day.confirmed += 1;
    if (assignment.status !== AssignmentStatus.DECLINED && assignment.status !== AssignmentStatus.SUPERSEDED) {
      day.planned += 1;
    }
  }
  return Array.from(days.values()).sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function sumStaffing(days: Staffing[]): Staffing {
  const sum = { total: 0, planned: 0, confirmed: 0 };
  for (const d of days) {
    sum.total += d.total;
    sum.planned += d.planned;
    sum.confirmed += d.confirmed;
  }
  return sum;
}

/** Offene Plätze je Veranstaltung. Veranstaltungen ohne Plätze fehlen. */
export function openSlotsByEvent(days: DayStaffing[]): Map<string, number> {
  const open = new Map<string, number>();
  for (const d of days) open.set(d.eventId, (open.get(d.eventId) ?? 0) + d.total - d.planned);
  return open;
}
