import { NextResponse } from "next/server";
import { DayDispositionKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { canReadEvent } from "@/lib/event-access";
import { slotIsBlocked, slotSummary } from "@/lib/slot-context";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const ok = await canReadEvent(session.user, params.id);
  if (!ok) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId");
  if (!eventDayId) {
    return NextResponse.json({ error: "eventDayId fehlt" }, { status: 400 });
  }

  const day = await prisma.eventDay.findFirst({
    where: { id: eventDayId, eventId: params.id },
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
                    include: { assignment: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!day) {
    return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  }

  if (day.kind === DayDispositionKind.NO_DISPO) {
    return NextResponse.json({ slots: [] });
  }

  const slots: { id: string; summary: string; free: boolean }[] = [];
  for (const area of day.areas) {
    for (const task of area.tasks) {
      for (const shift of task.shifts) {
        for (const slot of shift.slots) {
          const blocked = slot.isClosed || slotIsBlocked(slot.assignment);
          slots.push({
            id: slot.id,
            summary: slotSummary({
              ...slot,
              shift: {
                label: shift.label,
                startTime: shift.startTime,
                endTime: shift.endTime,
                task: {
                  name: task.name,
                  area: { name: area.name, eventDay: day },
                },
              },
            }),
            free: !blocked,
          });
        }
      }
    }
  }

  return NextResponse.json({ slots });
}
