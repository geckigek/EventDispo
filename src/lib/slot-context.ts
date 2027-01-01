import { format } from "date-fns";
import { de } from "date-fns/locale";
import { prisma } from "@/lib/prisma";
import { shiftDisplayLabel } from "@/lib/shift-display";

export async function loadSlotWithEvent(slotId: string) {
  return prisma.shiftSlot.findUnique({
    where: { id: slotId },
    include: {
      assignment: true,
      shift: {
        include: {
          task: {
            include: {
              area: {
                include: {
                  eventDay: { include: { event: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}

export function slotSummary(slot: {
  shift: {
    label: string;
    startTime: string;
    endTime: string | null;
    task: { name: string; area: { name: string; eventDay: { date: Date } } };
  };
  index: number;
}): string {
  const { shift } = slot;
  const time =
    shift.endTime && shift.endTime.length > 0
      ? `${shift.startTime}–${shift.endTime}`
      : `${shift.startTime}–Ende`;
  return `${shift.task.area.name} · ${shift.task.name} · ${shift.label} (${time}) · Platz ${slot.index + 1}`;
}

type SlotForDetails = {
  index: number;
  shift: {
    label: string;
    startTime: string;
    endTime: string | null;
    task: { name: string; area: { name: string; eventDay: { date: Date } } };
  };
};

export type SlotDetails = { date: string; time: string; area: string; shift: string };

/** Angaben zur Schicht für E-Mails und die öffentlichen Antwortseiten. */
export function slotDetails({ index, shift }: SlotForDetails): SlotDetails {
  return {
    date: format(shift.task.area.eventDay.date, "EEEE, d. MMMM yyyy", { locale: de }),
    time: `${shift.startTime}–${shift.endTime || "Ende"}`,
    area: `${shift.task.area.name} · ${shift.task.name}`,
    shift: [shiftDisplayLabel(shift.label), `Platz ${index + 1}`].filter(Boolean).join(" · "),
  };
}

/** Sortiert Schichten nach Tag und Beginn. */
export function compareSlotsByTime(a: SlotForDetails, b: SlotForDetails): number {
  return (
    a.shift.task.area.eventDay.date.getTime() - b.shift.task.area.eventDay.date.getTime() ||
    a.shift.startTime.localeCompare(b.shift.startTime)
  );
}

/** Slot gilt als von einer Person belegt (inkl. reserviert durch Selbstanmeldung). */
export function slotIsBlocked(assignment: { volunteerId: string | null; status: string } | null): boolean {
  if (!assignment?.volunteerId) return false;
  return true;
}
