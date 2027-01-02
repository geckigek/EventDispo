import { NextResponse } from "next/server";
import { z } from "zod";
import { DayDispositionKind, EventLifecycleStatus, ReplacementMode } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { canDeleteEvent, canReadEvent, getWritableEvent } from "@/lib/event-access";
import { canTransitionLifecycleManually, earlierLifecycleStatuses, EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import { locationSchema } from "@/lib/event-location";
import { ensureGeneralSignupAreasForDay } from "@/lib/general-signup-layout";
import { randomScheduleShareToken } from "@/lib/share-token";

const patchSchema = z
  .object({
    name: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    location: locationSchema.optional(),
    schedulePublishedAt: z.string().datetime().nullable().optional(),
    lifecycleStatus: z.nativeEnum(EventLifecycleStatus).optional(),
    /** Angezeigter Status; Pflicht beim Zurücksetzen, damit eine veraltete Seite nichts zurückdreht. */
    lifecycleStatusFrom: z.nativeEnum(EventLifecycleStatus).optional(),
    replacementMode: z.nativeEnum(ReplacementMode).optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.description !== undefined ||
      d.location !== undefined ||
      d.schedulePublishedAt !== undefined ||
      d.lifecycleStatus !== undefined ||
      d.replacementMode !== undefined,
    { message: "Keine Änderungen" },
  );

const patchDaySchema = z.object({
  dayId: z.string(),
  kind: z.nativeEnum(DayDispositionKind).optional(),
  note: z.string().nullable().optional(),
  showDispositionGrid: z.boolean().optional(),
  setupSignupEnabled: z.boolean().optional(),
  teardownSignupEnabled: z.boolean().optional(),
});

const patchDaysSchema = z.object({
  days: z.array(patchDaySchema),
});

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const allowed = await canReadEvent(session.user, params.id);
  if (!allowed) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const full = await prisma.event.findUnique({
    where: { id: params.id },
    include: {
      days: { orderBy: { date: "asc" } },
    },
  });

  // Der öffentliche Link zeigt alle Namen, die Infomail ist ein Entwurf: beides nur für die Planung.
  if (full && !(await getWritableEvent(session.user, params.id))) {
    full.scheduleShareToken = null;
    full.infoMail = null;
  }

  return NextResponse.json({ event: full });
}

export async function PATCH(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const writable = await getWritableEvent(session.user, params.id);
  if (!writable) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);

  if (json && typeof json === "object" && "days" in json) {
    const parsed = patchDaysSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
    }

    for (const d of parsed.data.days) {
      const day = await prisma.eventDay.findFirst({
        where: { id: d.dayId, eventId: params.id },
      });
      if (!day) continue;

      const mergedKind = d.kind ?? day.kind;
      const isNoDispo = mergedKind === DayDispositionKind.NO_DISPO;

      await prisma.eventDay.update({
        where: { id: d.dayId },
        data: {
          ...(d.kind !== undefined && { kind: d.kind }),
          ...(d.note !== undefined && { note: d.note }),
          ...(isNoDispo
            ? {
                showDispositionGrid: false,
                setupSignupEnabled: false,
                teardownSignupEnabled: false,
              }
            : {
                ...(d.showDispositionGrid !== undefined && { showDispositionGrid: d.showDispositionGrid }),
                ...(d.setupSignupEnabled !== undefined && { setupSignupEnabled: d.setupSignupEnabled }),
                ...(d.teardownSignupEnabled !== undefined && {
                  teardownSignupEnabled: d.teardownSignupEnabled,
                }),
              }),
        },
      });

      if (isNoDispo) {
        await prisma.dispositionArea.deleteMany({ where: { eventDayId: d.dayId } });
      } else {
        await ensureGeneralSignupAreasForDay(d.dayId);
      }
    }

    await logActivity({ action: "event.updated", eventId: params.id, details: "Tage" });

    const event = await prisma.event.findUnique({
      where: { id: params.id },
      include: { days: { orderBy: { date: "asc" } } },
    });
    return NextResponse.json({ event });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  if (parsed.data.lifecycleStatus !== undefined) {
    const cur = await prisma.event.findUnique({
      where: { id: params.id },
      select: { lifecycleStatus: true },
    });
    if (!cur) {
      return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
    }
    const { lifecycleStatus: to, lifecycleStatusFrom: shown } = parsed.data;
    if (shown !== undefined && shown !== cur.lifecycleStatus) {
      return NextResponse.json(
        { error: "Der Status wurde inzwischen geändert. Bitte lade die Seite neu." },
        { status: 409 },
      );
    }
    const reverting = shown !== undefined && earlierLifecycleStatuses(cur.lifecycleStatus).includes(to);
    if (!reverting && !canTransitionLifecycleManually(cur.lifecycleStatus, to)) {
      return NextResponse.json({ error: "Ungültiger Statuswechsel." }, { status: 400 });
    }
  }

  let scheduleShareToken: string | null | undefined = undefined;
  if (parsed.data.schedulePublishedAt !== undefined) {
    if (parsed.data.schedulePublishedAt) {
      const existing = await prisma.event.findUnique({
        where: { id: params.id },
        select: { scheduleShareToken: true },
      });
      scheduleShareToken = existing?.scheduleShareToken ?? randomScheduleShareToken();
    } else {
      scheduleShareToken = null;
    }
  }

  const event = await prisma.event.update({
    where: { id: params.id },
    data: {
      name: parsed.data.name,
      description: parsed.data.description === undefined ? undefined : parsed.data.description,
      location: parsed.data.location,
      schedulePublishedAt:
        parsed.data.schedulePublishedAt === undefined
          ? undefined
          : parsed.data.schedulePublishedAt
            ? new Date(parsed.data.schedulePublishedAt)
            : null,
      lifecycleStatus: parsed.data.lifecycleStatus,
      replacementMode: parsed.data.replacementMode,
      ...(scheduleShareToken !== undefined ? { scheduleShareToken } : {}),
    },
    include: { days: { orderBy: { date: "asc" } } },
  });

  const eventId = event.id;
  if (event.lifecycleStatus !== writable.lifecycleStatus) {
    await logActivity({
      action: "event.status",
      eventId,
      details: `${EVENT_LIFECYCLE_LABELS[writable.lifecycleStatus]} → ${EVENT_LIFECYCLE_LABELS[event.lifecycleStatus]}`,
    });
  }
  if (!!event.schedulePublishedAt !== !!writable.schedulePublishedAt) {
    await logActivity({ action: event.schedulePublishedAt ? "event.published" : "event.unpublished", eventId });
  }
  const changed = [
    event.name !== writable.name && `Name (bisher „${writable.name}“)`,
    event.description !== writable.description && "Beschreibung",
    event.location !== writable.location && "Ort",
    event.replacementMode !== writable.replacementMode && "Nachrücken nach einer Absage",
  ].filter(Boolean);
  if (changed.length > 0) {
    await logActivity({ action: "event.updated", eventId, details: `Geändert: ${changed.join(", ")}` });
  }

  return NextResponse.json({ event });
}

export async function DELETE(_req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const event = await prisma.event.findUnique({ where: { id: params.id }, select: { createdById: true, name: true } });
  if (!event || !(await canDeleteEvent(session.user, event))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  await prisma.event.delete({ where: { id: params.id } });
  await logActivity({ action: "event.deleted", details: `„${event.name}“` });
  return NextResponse.json({ ok: true });
}
