import { NextResponse } from "next/server";
import { z } from "zod";
import { AppPermission, DayDispositionKind, EventLifecycleStatus } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { eachDayOfInterval, format } from "date-fns";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent, isAdminOrPlanner } from "@/lib/event-access";
import { locationSchema } from "@/lib/event-location";
import { addUtcDays, daysCreateInput, loadTemplateDays } from "@/lib/event-structure";
import { toTemplateData } from "@/lib/event-templates";
import { roleHasPermission } from "@/lib/permissions";
import type { SessionUser } from "@/lib/session";
import { loadDayStaffing, openSlotsByEvent } from "@/lib/staffing";

const dayInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.nativeEnum(DayDispositionKind).optional(),
  note: z.string().optional().nullable(),
  showDispositionGrid: z.boolean().optional(),
  setupSignupEnabled: z.boolean().optional(),
  teardownSignupEnabled: z.boolean().optional(),
});

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  location: locationSchema.optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.array(dayInput).optional(),
});

/** Aus einer Vorlage oder einer früheren Veranstaltung; das Enddatum ergibt sich aus deren Tagen. */
const createFromSchema = createSchema.pick({ name: true, description: true, location: true, startDate: true }).extend({
  from: z.union([z.object({ templateId: z.string().min(1) }), z.object({ eventId: z.string().min(1) })]),
});

function lifecycleScopeFilter(scope: string | null): Prisma.EventWhereInput {
  if (scope === "past") {
    return { lifecycleStatus: EventLifecycleStatus.EVENT_COMPLETED };
  }
  if (scope === "all") {
    return {};
  }
  return { lifecycleStatus: { not: EventLifecycleStatus.EVENT_COMPLETED } };
}

/** Ohne den öffentlichen Link (er zeigt alle Namen) und den Entwurf der Infomail */
function toListItem<T extends { scheduleShareToken: unknown; infoMail: unknown }>(event: T) {
  return { ...event, scheduleShareToken: undefined, infoMail: undefined };
}

export async function GET(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "active";
  const lifecycleWhere = lifecycleScopeFilter(scope);

  const { userId } = session.user;

  const poolCount = () => prisma.volunteer.count();
  const eventInclude = { _count: { select: { days: true as const } } };

  if (isAdminOrPlanner(session.user)) {
    const [events, staffing, volunteerPoolCount] = await Promise.all([
      prisma.event.findMany({
        where: lifecycleWhere,
        orderBy: { startDate: "desc" },
        include: eventInclude,
      }),
      scope === "active" ? loadDayStaffing(lifecycleWhere) : [],
      poolCount(),
    ]);
    const openSlots = openSlotsByEvent(staffing);
    return NextResponse.json({
      events: events.map((e) => toListItem({ ...e, openSlots: openSlots.get(e.id) })),
      volunteerPoolCount,
    });
  }

  const myAssignments = await prisma.assignment.findMany({
    where: { volunteer: { userId } },
    select: {
      shiftSlot: {
        select: {
          shift: {
            select: {
              task: {
                select: {
                  area: { select: { eventDay: { select: { eventId: true } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  const myEventIds = Array.from(
    new Set(myAssignments.map((a) => a.shiftSlot.shift.task.area.eventDay.eventId)),
  );

  const helperOr: Prisma.EventWhereInput[] = [
    { schedulePublishedAt: { not: null } },
    { lifecycleStatus: EventLifecycleStatus.REGISTRATION_OPEN },
    ...(myEventIds.length > 0 ? [{ id: { in: myEventIds } }] : []),
  ];

  const [events, volunteerPoolCount] = await Promise.all([
    prisma.event.findMany({
      where: {
        AND: [{ OR: helperOr }, lifecycleWhere],
      },
      orderBy: { startDate: "desc" },
      include: eventInclude,
    }),
    poolCount(),
  ]);

  return NextResponse.json({ events: events.map(toListItem), volunteerPoolCount });
}

export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const canCreate = await roleHasPermission(session.user.role, AppPermission.EVENTS_CREATE);
  if (!canCreate) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  if (json && typeof json === "object" && "from" in json) return createFrom(session.user, json);

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten", details: parsed.error.flatten() }, { status: 400 });
  }

  const start = new Date(parsed.data.startDate);
  const end = new Date(parsed.data.endDate);
  if (end < start) {
    return NextResponse.json({ error: "Enddatum vor Startdatum" }, { status: 400 });
  }

  const defaultDays = eachDayOfInterval({ start, end }).map((d) => ({
    date: format(d, "yyyy-MM-dd"),
    kind: DayDispositionKind.EVENT,
    showDispositionGrid: true,
    setupSignupEnabled: false,
    teardownSignupEnabled: false,
  }));

  const dayMap = new Map(
    (parsed.data.days ?? []).map((d) => [
      d.date,
      {
        kind: d.kind ?? DayDispositionKind.EVENT,
        note: d.note ?? null,
        showDispositionGrid: d.showDispositionGrid ?? true,
        setupSignupEnabled: d.setupSignupEnabled ?? false,
        teardownSignupEnabled: d.teardownSignupEnabled ?? false,
      },
    ]),
  );

  const daysPayload = defaultDays.map((d) => {
    const o = dayMap.get(d.date);
    return {
      date: new Date(d.date),
      kind: o?.kind ?? d.kind,
      note: o?.note ?? null,
      showDispositionGrid: o?.showDispositionGrid ?? d.showDispositionGrid,
      setupSignupEnabled: o?.setupSignupEnabled ?? d.setupSignupEnabled,
      teardownSignupEnabled: o?.teardownSignupEnabled ?? d.teardownSignupEnabled,
    };
  });

  const event = await prisma.event.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      location: parsed.data.location,
      startDate: start,
      endDate: end,
      createdById: session.user.userId,
      days: {
        create: daysPayload,
      },
    },
    include: { days: true },
  });
  await logActivity({ action: "event.created", eventId: event.id });

  return NextResponse.json({ event });
}

async function createFrom(user: SessionUser, json: unknown) {
  const parsed = createFromSchema.safeParse(json);
  const start = new Date(parsed.success ? parsed.data.startDate : NaN);
  if (!parsed.success || Number.isNaN(start.getTime())) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }
  const { name, description, location, from } = parsed.data;

  let days;
  if ("templateId" in from) {
    const template = await prisma.eventTemplate.findUnique({ where: { id: from.templateId } });
    if (!template) return NextResponse.json({ error: "Diese Vorlage gibt es nicht mehr." }, { status: 404 });
    days = toTemplateData(template).days;
  } else {
    // Nur kopieren, was die Person auch bearbeiten darf.
    const source = await getWritableEvent(user, from.eventId);
    if (!source) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
    days = await loadTemplateDays(source.id);
  }

  const event = await prisma.event.create({
    data: {
      name,
      description: description ?? null,
      location,
      startDate: start,
      endDate: addUtcDays(start, days.length - 1),
      createdById: user.userId,
      days: { create: daysCreateInput(days, start) },
    },
    include: { days: true },
  });
  await logActivity({
    action: "event.created",
    eventId: event.id,
    details: "templateId" in from ? "Aus einer Vorlage" : "Kopie einer früheren Veranstaltung",
  });
  if ("templateId" in from) {
    await prisma.eventTemplate.updateMany({ where: { id: from.templateId }, data: { lastUsedFor: name } });
  }
  return NextResponse.json({ event });
}
