import { NextResponse } from "next/server";
import { z } from "zod";
import { DayDispositionKind } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { extraDayRange, gapDays } from "@/lib/event-days";
import { ensureGeneralSignupAreasForDay } from "@/lib/general-signup-layout";

const schema = z.object({
  kind: z.enum(["SETUP", "TEARDOWN"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Hängt einen Aufbautag vorne oder einen Abbautag hinten an und verlängert die Veranstaltung entsprechend. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }
  if (!(await getWritableEvent(session.user, params.id))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  const day = new Date(parsed.success ? parsed.data.date : NaN);
  if (!parsed.success || Number.isNaN(day.getTime()) || iso(day) !== parsed.data.date) {
    return NextResponse.json({ error: "Ungültiges Datum" }, { status: 400 });
  }
  const { kind, date } = parsed.data;

  const newDayId = await prisma.$transaction(async (tx) => {
    // Sperre, damit zwei gleichzeitige Anfragen nicht denselben Tag anlegen.
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${params.id} FOR UPDATE`;
    const event = await tx.event.findUniqueOrThrow({
      where: { id: params.id },
      include: { days: { select: { date: true }, orderBy: { date: "asc" } } },
    });
    const first = iso(event.days[0]?.date ?? event.startDate);
    const last = iso(event.days[event.days.length - 1]?.date ?? event.endDate);
    const { min, max } = extraDayRange(kind, first, last);
    if (date < min || date > max) return null;

    await tx.eventDay.createMany({
      data: gapDays(kind, date, first, last).map((d) => ({
        eventId: event.id,
        date: new Date(d),
        kind: DayDispositionKind.NO_DISPO,
        showDispositionGrid: false,
      })),
    });
    const created = await tx.eventDay.create({
      data: {
        eventId: event.id,
        date: day,
        kind,
        setupSignupEnabled: kind === "SETUP",
        teardownSignupEnabled: kind === "TEARDOWN",
      },
    });
    await tx.event.update({
      where: { id: event.id },
      data: kind === "SETUP" ? { startDate: day } : { endDate: day },
    });
    return created.id;
  });
  if (!newDayId) {
    return NextResponse.json(
      {
        error:
          kind === "SETUP"
            ? "Der Aufbautag muss in den 14 Tagen vor dem ersten Tag liegen."
            : "Der Abbautag muss in den 14 Tagen nach dem letzten Tag liegen.",
      },
      { status: 400 },
    );
  }
  await ensureGeneralSignupAreasForDay(newDayId);
  await logActivity({
    action: "event.updated",
    eventId: params.id,
    details: `${kind === "SETUP" ? "Aufbautag" : "Abbautag"} ${date.split("-").reverse().join(".")} hinzugefügt`,
  });

  const days = await prisma.eventDay.findMany({ where: { eventId: params.id }, orderBy: { date: "asc" } });
  return NextResponse.json({ days }, { status: 201 });
}
