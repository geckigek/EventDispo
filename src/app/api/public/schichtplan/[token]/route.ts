import { NextResponse } from "next/server";
import { DayDispositionKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { params: Promise<{ token: string }> };

const dayInclude = {
  areas: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      tasks: {
        orderBy: { sortOrder: "asc" as const },
        include: {
          shifts: {
            orderBy: { sortOrder: "asc" as const },
            include: {
              slots: {
                orderBy: { index: "asc" as const },
                include: {
                  assignment: { include: { volunteer: true } },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

export async function GET(req: Request, props: Params) {
  const params = await props.params;
  const token = params.token?.trim();
  if (!token) {
    return NextResponse.json({ error: "Ungültiger Link" }, { status: 404 });
  }

  const event = await prisma.event.findFirst({
    where: {
      scheduleShareToken: token,
      schedulePublishedAt: { not: null },
    },
    include: {
      days: { orderBy: { date: "asc" } },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Schichtplan nicht verfügbar oder Link ungültig." }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  let eventDayId = searchParams.get("eventDayId")?.trim() ?? null;

  const dayTabs = event.days.map((d) => ({
    id: d.id,
    dateIso: d.date.toISOString(),
    kind: d.kind,
  }));

  if (!eventDayId) {
    const firstDispo = event.days.find((d) => d.kind !== DayDispositionKind.NO_DISPO);
    eventDayId = firstDispo?.id ?? null;
  }

  if (!eventDayId) {
    return NextResponse.json({
      ok: true as const,
      eventName: event.name,
      days: dayTabs,
      activeEventDayId: null,
      day: null,
      noDispo: false as const,
    });
  }

  const dayMeta = event.days.find((d) => d.id === eventDayId);
  if (!dayMeta) {
    return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  }

  if (dayMeta.kind === DayDispositionKind.NO_DISPO) {
    return NextResponse.json({
      ok: true as const,
      eventName: event.name,
      days: dayTabs,
      activeEventDayId: eventDayId,
      day: null,
      noDispo: true as const,
    });
  }

  const day = await prisma.eventDay.findFirst({
    where: { id: eventDayId, eventId: event.id },
    include: dayInclude,
  });

  if (!day) {
    return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true as const,
    eventName: event.name,
    days: dayTabs,
    activeEventDayId: eventDayId,
    day,
    noDispo: false as const,
  });
}
