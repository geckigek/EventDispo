import { format } from "date-fns";
import { de } from "date-fns/locale";
import { buildDispositionGridPdfBuffer } from "@/lib/pdf-schedule";
import { prisma } from "@/lib/prisma";

/** Ein Tag mit allem, was im Schichtplan-PDF steht */
export function loadDayForPdf(eventId: string, eventDayId: string) {
  return prisma.eventDay.findFirst({
    where: { id: eventDayId, eventId },
    include: {
      areas: {
        orderBy: { sortOrder: "asc" },
        include: {
          tasks: {
            orderBy: { sortOrder: "asc" },
            include: {
              shifts: {
                orderBy: { sortOrder: "asc" },
                include: {
                  slots: {
                    orderBy: { index: "asc" },
                    include: { assignment: { include: { volunteer: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

export const planFileName = (date: Date) => `Schichtplan-${date.toISOString().slice(0, 10)}.pdf`;

/** Schichtplan eines ganzen Tages als E-Mail-Anhang; null, wenn es den Tag nicht gibt */
export async function planAttachment(event: { id: string; name: string }, eventDayId: string) {
  const day = await loadDayForPdf(event.id, eventDayId);
  if (!day) return null;
  const content = await buildDispositionGridPdfBuffer({
    title: event.name,
    subtitle: format(day.date, "EEEE, d. MMMM yyyy", { locale: de }),
    day,
  });
  return { filename: planFileName(day.date), content, contentType: "application/pdf" };
}
