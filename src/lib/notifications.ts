import {
  AppPermission,
  AssignmentStatus,
  CompetingInviteStatus,
  EventLifecycleStatus,
  NotificationKind,
  OfferBundleStatus,
  SelfSignupStatus,
  SystemRole,
} from "@prisma/client";
import { isAdminOrPlanner } from "@/lib/event-access";
import { loadMyShifts } from "@/lib/my-shifts";
import { roleHasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";
import { compareSlotsByTime, slotDetails, type SlotDetails } from "@/lib/slot-context";
import { todayDate } from "@/lib/station-history";

const KEEP_DAYS = 90;
const NEWS_LIMIT = 20;

/** Offene Aufgabe: bleibt stehen, bis sie erledigt ist. */
export type Todo = { id: string; title: string; text: string; href: string };
export type News = {
  id: string;
  kind: NotificationKind;
  title: string;
  text: string;
  href: string;
  createdAt: string;
  read: boolean;
};
export type NotificationList = { todos: Todo[]; news: News[]; unread: number };

const shiftCount = (n: number) => (n === 1 ? "1 Schicht" : `${n} Schichten`);
const shiftLines = (shifts: SlotDetails[]) => shifts.map((s) => `${s.date}, ${s.time} · ${s.area}`).join("\n");

/** Begleitet eine bereits gespeicherte Aktion; ein Fehler hier darf sie nicht scheitern lassen. */
async function store(
  userIds: string[],
  eventId: string,
  kind: NotificationKind,
  title: (eventName: string) => string,
  shifts: SlotDetails[],
) {
  if (userIds.length === 0 || shifts.length === 0) return;
  try {
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true } });
    if (!event) return;
    const expired = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
    await prisma.$transaction([
      prisma.notification.deleteMany({ where: { createdAt: { lt: expired } } }),
      prisma.notification.createMany({
        data: userIds.map((userId) => ({ userId, eventId, kind, title: title(event.name), text: shiftLines(shifts) })),
      }),
    ]);
  } catch (e) {
    console.error("[notifications]", e);
  }
}

/** An alle, die Veranstaltungen planen dürfen */
async function notifyPlanners(
  eventId: string,
  kind: NotificationKind,
  title: (eventName: string) => string,
  shifts: SlotDetails[],
) {
  const allowed = await prisma.rolePermission.findMany({
    where: {
      permission: AppPermission.EVENT_DISPOSITION_EDIT,
      role: { in: [SystemRole.EVENT_PLANNER, SystemRole.EVENT_ADMIN] },
    },
    select: { role: true },
  });
  const users = await prisma.user.findMany({
    where: { role: { in: [SystemRole.ADMIN, ...allowed.map((r) => r.role)] } },
    select: { id: true },
  });
  await store(users.map((u) => u.id), eventId, kind, title, shifts);
}

/** Zusagen per Link oder in der Anwendung. Alle Plätze müssen zur selben Person und Veranstaltung gehören. */
export async function notifyHelperAccepted(shiftSlotIds: string[]) {
  if (shiftSlotIds.length === 0) return;
  const rows = await prisma.assignment.findMany({
    where: { shiftSlotId: { in: shiftSlotIds }, volunteerId: { not: null } },
    include: {
      volunteer: { select: { fullName: true } },
      shiftSlot: {
        include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
      },
    },
  });
  const name = rows[0]?.volunteer?.fullName;
  if (!name) return;
  const slots = rows.map((r) => r.shiftSlot).sort(compareSlotsByTime);
  await notifyPlanners(
    slots[0].shift.task.area.eventDay.eventId,
    NotificationKind.HELPER_ACCEPTED,
    (event) => `${event}: ${name} hat zugesagt`,
    slots.map(slotDetails),
  );
}

export const notifyHelperDeclined = (eventId: string, name: string, shifts: SlotDetails[]) =>
  notifyPlanners(eventId, NotificationKind.HELPER_DECLINED, (event) => `${event}: ${name} hat abgesagt`, shifts);

const HELPER_TITLES = {
  SHIFT_CONFIRMED: (event: string) => `${event}: Du bist fest eingeteilt`,
  SHIFT_REJECTED: (event: string) => `${event}: Deine Anfrage wurde abgelehnt`,
  SHIFT_DROPPED: (event: string) => `${event}: Deine Schicht entfällt`,
};

/** Nachricht der Planung an eine Person; ohne verknüpftes Konto bleibt es bei der E-Mail. */
export const notifyVolunteer = (
  volunteer: { userId: string | null },
  eventId: string,
  kind: keyof typeof HELPER_TITLES,
  shifts: SlotDetails[],
) => store(volunteer.userId ? [volunteer.userId] : [], eventId, kind, HELPER_TITLES[kind], shifts);

/** Anfragen von Helfern, über die noch niemand entschieden hat */
async function plannerTodos(): Promise<Todo[]> {
  const requests = await prisma.selfSignupRequest.findMany({
    where: {
      status: SelfSignupStatus.PENDING,
      shiftSlot: {
        assignment: { status: AssignmentStatus.RESERVED_SELF },
        shift: {
          task: {
            area: { eventDay: { event: { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
    select: {
      volunteerId: true,
      volunteer: { select: { fullName: true } },
      shiftSlot: {
        select: {
          assignment: { select: { volunteerId: true } },
          shift: {
            select: {
              task: {
                select: { area: { select: { eventDay: { select: { event: { select: { id: true, name: true } } } } } } },
              },
            },
          },
        },
      },
    },
  });
  const groups = new Map<string, { name: string; event: { id: string; name: string }; count: number }>();
  for (const r of requests) {
    if (r.shiftSlot.assignment?.volunteerId !== r.volunteerId) continue;
    const { event } = r.shiftSlot.shift.task.area.eventDay;
    const key = `${event.id}:${r.volunteerId}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { name: r.volunteer.fullName, event, count: 1 });
  }
  return Array.from(groups, ([key, g]) => ({
    id: `request:${key}`,
    title: `${g.name} möchte helfen`,
    text: `${g.event.name}: ${shiftCount(g.count)} zu- oder ablehnen`,
    href: `/events/${g.event.id}/schichtplan`,
  }));
}

/** Anfragen der Planung, die die Person hinter dem Konto noch beantworten soll */
async function helperTodos(userId: string): Promise<Todo[]> {
  const notExpired = { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] };
  const [shifts, invites, bundles] = await Promise.all([
    loadMyShifts(userId),
    prisma.slotCompetingInvite.findMany({
      where: {
        volunteer: { userId },
        status: CompetingInviteStatus.PENDING,
        // Sammelanfragen stehen schon in den eigenen Schichten
        batchToken: null,
        ...notExpired,
        shiftSlot: {
          AND: { OR: [{ assignment: null }, { assignment: { volunteerId: null } }] },
          shift: { task: { area: { eventDay: { date: { gte: todayDate() } } } } },
        },
      },
      select: {
        token: true,
        shiftSlot: {
          select: {
            shift: {
              select: {
                task: { select: { area: { select: { eventDay: { select: { event: { select: { name: true } } } } } } } },
              },
            },
          },
        },
      },
    }),
    prisma.offerBundle.findMany({
      where: { volunteer: { userId }, status: OfferBundleStatus.OPEN, ...notExpired },
      select: { token: true, event: { select: { name: true } } },
    }),
  ]);

  const requested = new Map<string, { name: string; count: number }>();
  for (const s of shifts) {
    if (s.state !== "requested") continue;
    requested.set(s.eventId, { name: s.eventName, count: (requested.get(s.eventId)?.count ?? 0) + 1 });
  }
  return [
    ...Array.from(requested, ([eventId, g]) => ({
      id: `shift:${eventId}`,
      title: `${g.name}: Kannst du helfen?`,
      text: `${shiftCount(g.count)} zu- oder absagen`,
      href: "/meine-schichten",
    })),
    ...invites.map((i) => ({
      id: `invite:${i.token}`,
      title: `${i.shiftSlot.shift.task.area.eventDay.event.name}: Kannst du helfen?`,
      text: "Mehrere Personen sind gefragt, die erste Zusage zählt",
      href: `/a/einladung/${i.token}`,
    })),
    ...bundles.map((b) => ({
      id: `offer:${b.token}`,
      title: `${b.event.name}: Kannst du helfen?`,
      text: "Such dir eine von mehreren Schichten aus",
      href: `/a/vorschlag/${b.token}`,
    })),
  ];
}

export async function loadNotifications(user: SessionUser): Promise<NotificationList> {
  const canPlan =
    isAdminOrPlanner(user) && (await roleHasPermission(user.role, AppPermission.EVENT_DISPOSITION_EDIT));
  const [planner, helper, rows, unreadNews] = await Promise.all([
    canPlan ? plannerTodos() : [],
    helperTodos(user.userId),
    prisma.notification.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: "desc" },
      take: NEWS_LIMIT,
    }),
    prisma.notification.count({ where: { userId: user.userId, readAt: null } }),
  ]);
  const todos = [...planner, ...helper];
  return {
    todos,
    news: rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      text: n.text,
      href: n.kind === NotificationKind.SHIFT_CONFIRMED ? "/meine-schichten" : `/events/${n.eventId}/schichtplan`,
      createdAt: n.createdAt.toISOString(),
      read: n.readAt !== null,
    })),
    unread: todos.length + unreadNews,
  };
}
