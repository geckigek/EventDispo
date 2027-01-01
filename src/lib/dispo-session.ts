import { EventLifecycleStatus, SystemRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";

/** Volunteer-ID und Selbstanmeldung-Flag für DispoBoard (pro Event / Session). */
export async function loadDispoSessionFlags(user: SessionUser, eventId: string) {
  const eventMeta = await prisma.event.findUnique({
    where: { id: eventId },
    select: { lifecycleStatus: true },
  });

  const userRow = await prisma.user.findUnique({
    where: { id: user.userId },
    include: { volunteer: true },
  });

  let myVolunteerId: string | null = null;
  let allowSelfSignup = false;
  if (userRow?.volunteer) {
    myVolunteerId = userRow.volunteer.id;
    if (
      user.role === SystemRole.HELPER &&
      eventMeta?.lifecycleStatus === EventLifecycleStatus.REGISTRATION_OPEN
    ) {
      allowSelfSignup = true;
    }
  }

  return { myVolunteerId, allowSelfSignup };
}
