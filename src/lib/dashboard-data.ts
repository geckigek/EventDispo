import { EventLifecycleStatus, SystemRole } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { loadDayStaffing, openSlotsByEvent, sumStaffing } from "@/lib/staffing";

/** Sichtbarkeit wie in GET /api/events, ohne abgeschlossene Veranstaltungen. */
function visibleActiveEvents(user: SessionUser): Prisma.EventWhereInput {
  const active: Prisma.EventWhereInput = { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } };
  if (user.role === SystemRole.HELPER) {
    return {
      AND: [
        active,
        {
          OR: [
            { schedulePublishedAt: { not: null } },
            { lifecycleStatus: EventLifecycleStatus.REGISTRATION_OPEN },
            {
              days: {
                some: {
                  areas: {
                    some: {
                      tasks: {
                        some: {
                          shifts: { some: { slots: { some: { assignment: { volunteer: { userId: user.userId } } } } } },
                        },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    };
  }
  return active;
}

export async function loadDashboardData(user: SessionUser) {
  const eventWhere = visibleActiveEvents(user);
  const events = await prisma.event.findMany({
    where: eventWhere,
    orderBy: { startDate: "asc" },
    take: 4,
    select: { id: true, name: true, startDate: true, endDate: true, lifecycleStatus: true },
  });

  // Besetzungszahlen sind Planungsdaten und für Helfer nicht gedacht.
  if (user.role === SystemRole.HELPER) {
    return { events: events.map((e) => ({ ...e, openSlots: undefined })), staffing: null };
  }

  const days = await loadDayStaffing(eventWhere);
  const openSlots = openSlotsByEvent(days);
  return {
    events: events.map((e) => ({ ...e, openSlots: openSlots.get(e.id) })),
    staffing: sumStaffing(days),
  };
}
