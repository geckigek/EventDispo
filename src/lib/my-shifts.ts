import { AssignmentStatus, EventLifecycleStatus } from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { compareSlotsByTime, slotDetails, type SlotDetails } from "@/lib/slot-context";
import { todayDate } from "@/lib/station-history";

/** confirmed: fest eingeteilt, requested: Planung wartet auf Antwort, waiting: eigene Anfrage noch nicht entschieden */
export type MyShiftState = "confirmed" | "requested" | "waiting";
export type MyShift = {
  slotId: string;
  eventId: string;
  eventName: string;
  state: MyShiftState;
  /** Tag als yyyy-MM-dd */
  day: string;
  slot: SlotDetails;
  /** Hinweis der Station, z. B. Treffpunkt */
  hint: string | null;
};

/** Kommende Schichten der Person hinter dem Konto. Nur Vorgemerktes, das noch nicht angefragt ist, fehlt bewusst. */
export async function loadMyShifts(userId: string): Promise<MyShift[]> {
  const rows = await prisma.assignment.findMany({
    where: {
      volunteer: { userId },
      OR: [
        { status: { in: [AssignmentStatus.CONFIRMED, AssignmentStatus.RESERVED_SELF] } },
        { status: AssignmentStatus.DRAFT, inviteSentAt: { not: null } },
      ],
      shiftSlot: {
        isClosed: false,
        shift: {
          task: {
            area: {
              eventDay: {
                date: { gte: todayDate() },
                event: { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } },
              },
            },
          },
        },
      },
    },
    include: {
      shiftSlot: {
        include: {
          shift: { include: { task: { include: { area: { include: { eventDay: { include: { event: true } } } } } } } },
        },
      },
    },
  });
  return rows
    .sort((a, b) => compareSlotsByTime(a.shiftSlot, b.shiftSlot))
    .map(({ status, shiftSlot }) => {
      const { task } = shiftSlot.shift;
      const { event } = task.area.eventDay;
      return {
        slotId: shiftSlot.id,
        eventId: event.id,
        eventName: event.name,
        state:
          status === AssignmentStatus.CONFIRMED
            ? "confirmed"
            : status === AssignmentStatus.RESERVED_SELF
              ? "waiting"
              : "requested",
        day: format(task.area.eventDay.date, "yyyy-MM-dd"),
        slot: slotDetails(shiftSlot),
        hint: task.subtitle?.trim() || null,
      };
    });
}
