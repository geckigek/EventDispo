import { notFound, redirect } from "next/navigation";
import { AppPermission, AssignmentStatus, EventLifecycleStatus, SelfSignupStatus, SystemRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { canReadEvent, getWritableEvent } from "@/lib/event-access";
import { loadDispoSessionFlags } from "@/lib/dispo-session";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";
import { randomScheduleShareToken } from "@/lib/share-token";
import { roleHasPermission } from "@/lib/permissions";
import type { DayRow, EventPayload, PendingSu, RosterVol } from "@/app/events/[id]/types";

export type EventSubpageContext = {
  userId: string;
  role: SystemRole;
  canWrite: boolean;
  canPlan: boolean;
  isAdmin: boolean;
  canManageLifecycle: boolean;
  canDeleteEvent: boolean;
  event: EventPayload;
  rosterVolunteers: RosterVol[];
  pendingSelfSignups: PendingSu[];
  dispoSession: { myVolunteerId: string | null; allowSelfSignup: boolean };
};

function serializeEvent(
  event: {
    id: string;
    name: string;
    description: string | null;
    startDate: Date;
    endDate: Date;
    lifecycleStatus: EventLifecycleStatus;
    schedulePublishedAt: Date | null;
    scheduleShareToken?: string | null;
    days: {
      id: string;
      date: Date;
      kind: DayRow["kind"];
      note: string | null;
      showDispositionGrid: boolean;
      setupSignupEnabled: boolean;
      teardownSignupEnabled: boolean;
    }[];
  },
  opts?: { includeShareToken: boolean },
): EventPayload {
  const base: EventPayload = {
    id: event.id,
    name: event.name,
    description: event.description,
    startDate: event.startDate.toISOString(),
    endDate: event.endDate.toISOString(),
    lifecycleStatus: event.lifecycleStatus,
    schedulePublishedAt: event.schedulePublishedAt?.toISOString() ?? null,
    days: event.days.map((d) => ({
      id: d.id,
      date: d.date.toISOString(),
      kind: d.kind,
      note: d.note,
      showDispositionGrid: d.showDispositionGrid,
      setupSignupEnabled: d.setupSignupEnabled,
      teardownSignupEnabled: d.teardownSignupEnabled,
    })),
  };
  if (opts?.includeShareToken) {
    base.scheduleShareToken = event.scheduleShareToken ?? null;
  }
  return base;
}

/** Lädt Event + Berechtigungen für Unterseiten (nach canRead). */
export async function loadEventSubpageContext(eventId: string): Promise<EventSubpageContext> {
  const session = await getAppSession();
  if (!session.user) {
    redirect("/login");
  }

  const allowed = await canReadEvent(session.user, eventId);
  if (!allowed) {
    notFound();
  }

  let event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { days: { orderBy: { date: "asc" } } },
  });

  if (!event) {
    notFound();
  }

  const writable = await getWritableEvent(session.user, eventId);
  const canWrite = !!writable;
  const plannerOrAdmin =
    session.user.role === SystemRole.ADMIN ||
    session.user.role === SystemRole.EVENT_PLANNER ||
    session.user.role === SystemRole.EVENT_ADMIN;
  const canPlan = canWrite && plannerOrAdmin;
  const canManageLifecycle =
    canWrite &&
    (session.user.role === SystemRole.ADMIN || session.user.role === SystemRole.EVENT_ADMIN);
  const canDeleteEvent =
    canWrite && (await roleHasPermission(session.user.role, AppPermission.EVENT_DELETE));

  if (writable && event.schedulePublishedAt && !event.scheduleShareToken) {
    await prisma.event.update({
      where: { id: eventId },
      data: { scheduleShareToken: randomScheduleShareToken() },
    });
    const refreshed = await prisma.event.findUnique({
      where: { id: eventId },
      include: { days: { orderBy: { date: "asc" } } },
    });
    if (refreshed) event = refreshed;
  }

  const [allVolunteers, pendingSignups] = await Promise.all([
    canPlan
      ? prisma.volunteer.findMany({
          orderBy: { fullName: "asc" },
          select: { id: true, fullName: true, email: true },
        })
      : Promise.resolve([]),
    prisma.selfSignupRequest.findMany({
      where: {
        status: SelfSignupStatus.PENDING,
        shiftSlot: {
          assignment: { status: AssignmentStatus.RESERVED_SELF },
          shift: {
            task: {
              area: {
                eventDay: { eventId },
              },
            },
          },
        },
      },
      include: {
        volunteer: { select: { fullName: true, email: true } },
        shiftSlot: {
          include: {
            assignment: { select: { volunteerId: true } },
            shift: {
              include: { task: { include: { area: { include: { eventDay: true } } } } },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  // Nur für die Planung und nur, solange der Platz noch für die Person reserviert ist.
  const pendingSelfSignups = !canPlan
    ? []
    : pendingSignups
        .filter((s) => s.shiftSlot.assignment?.volunteerId === s.volunteerId)
        .sort((a, b) => compareSlotsByTime(a.shiftSlot, b.shiftSlot))
        .map((s) => {
          const d = slotDetails(s.shiftSlot);
          return {
            id: s.id,
            volunteerId: s.volunteerId,
            volunteerName: s.volunteer.fullName,
            volunteerEmail: s.volunteer.email,
            summary: `${d.date}, ${d.time} · ${d.area} · ${d.shift}`,
          };
        });

  const dispoSession = await loadDispoSessionFlags(session.user, eventId);

  return {
    userId: session.user.userId,
    role: session.user.role,
    canWrite,
    canPlan,
    isAdmin: session.user.role === SystemRole.ADMIN,
    canManageLifecycle,
    canDeleteEvent,
    event: serializeEvent(event, { includeShareToken: canPlan }),
    rosterVolunteers: allVolunteers,
    pendingSelfSignups,
    dispoSession,
  };
}

/** Nur Planer/Admin mit Schreibrecht, sonst Redirect zur Event-Übersicht. */
export async function requireEventPlanner(eventId: string): Promise<EventSubpageContext> {
  const ctx = await loadEventSubpageContext(eventId);
  if (!ctx.canPlan) {
    redirect(`/events/${eventId}`);
  }
  return ctx;
}

/** Leichtgewichtig für Layout-Navigation (keine Helfer-/Signup-Listen). */
export async function loadEventNavContext(eventId: string) {
  const session = await getAppSession();
  if (!session.user) {
    redirect("/login");
  }

  const allowed = await canReadEvent(session.user, eventId);
  if (!allowed) {
    notFound();
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { name: true },
  });

  if (!event) {
    notFound();
  }

  const canWrite = !!(await getWritableEvent(session.user, eventId));
  const plannerOrAdmin =
    session.user.role === SystemRole.ADMIN ||
    session.user.role === SystemRole.EVENT_PLANNER ||
    session.user.role === SystemRole.EVENT_ADMIN;
  const canPlan = canWrite && plannerOrAdmin;

  return { eventName: event.name, canPlan };
}
