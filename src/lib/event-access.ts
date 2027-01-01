import { AppPermission, SystemRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { roleHasPermission } from "@/lib/permissions";
import { isRegistrationPhaseOpen } from "@/lib/event-lifecycle";

export function isAdminOrPlanner(user: SessionUser): boolean {
  return (
    user.role === SystemRole.ADMIN ||
    user.role === SystemRole.EVENT_PLANNER ||
    user.role === SystemRole.EVENT_ADMIN
  );
}

export async function getWritableEvent(user: SessionUser, eventId: string) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return null;
  if (user.role === SystemRole.ADMIN) return event;
  if (
    (user.role === SystemRole.EVENT_PLANNER || user.role === SystemRole.EVENT_ADMIN) &&
    event.createdById === user.userId
  ) {
    const can = await roleHasPermission(user.role, AppPermission.EVENT_DISPOSITION_EDIT);
    return can ? event : null;
  }
  return null;
}

export async function canReadEvent(user: SessionUser, eventId: string): Promise<boolean> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, createdById: true, schedulePublishedAt: true, lifecycleStatus: true },
  });
  if (!event) return false;
  if (user.role === SystemRole.ADMIN) return true;
  if (
    (user.role === SystemRole.EVENT_PLANNER || user.role === SystemRole.EVENT_ADMIN) &&
    event.createdById === user.userId
  )
    return true;
  if (event.schedulePublishedAt) return true;

  if (user.role === SystemRole.HELPER && isRegistrationPhaseOpen(event.lifecycleStatus)) {
    const linked = await prisma.volunteer.findFirst({
      where: { userId: user.userId },
      select: { id: true },
    });
    if (linked) return true;
  }

  if (user.role === SystemRole.HELPER) {
    const assigned = await prisma.assignment.findFirst({
      where: {
        volunteer: { userId: user.userId },
        shiftSlot: {
          shift: {
            task: {
              area: {
                eventDay: { eventId },
              },
            },
          },
        },
      },
    });
    return !!assigned;
  }

  return false;
}
