import { AssignmentStatus, DayDispositionKind, EventLifecycleStatus, SystemRole } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME } from "@/lib/general-signup-layout";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";

/** Sichtbarkeit wie in GET /api/events, ohne abgeschlossene Veranstaltungen. */
function visibleActiveEvents(user: SessionUser): Prisma.EventWhereInput {
  const active: Prisma.EventWhereInput = { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } };
  if (user.role === SystemRole.ADMIN) return active;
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
  return { ...active, createdById: user.userId };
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
  if (user.role === SystemRole.HELPER) return { events, staffing: null };

  const slotWhere: Prisma.ShiftSlotWhereInput = {
    isClosed: false,
    shift: {
      task: {
        area: {
          name: { notIn: [GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME] },
          eventDay: { kind: { not: DayDispositionKind.NO_DISPO }, event: eventWhere },
        },
      },
    },
  };
  const [total, planned, confirmed] = await Promise.all([
    prisma.shiftSlot.count({ where: slotWhere }),
    prisma.shiftSlot.count({
      where: {
        ...slotWhere,
        assignment: {
          volunteerId: { not: null },
          status: { notIn: [AssignmentStatus.DECLINED, AssignmentStatus.SUPERSEDED] },
        },
      },
    }),
    prisma.shiftSlot.count({
      where: { ...slotWhere, assignment: { volunteerId: { not: null }, status: AssignmentStatus.CONFIRMED } },
    }),
  ]);
  return { events, staffing: { total, planned, confirmed } };
}
