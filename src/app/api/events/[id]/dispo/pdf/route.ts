import { NextResponse } from "next/server";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { DayDispositionKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { canReadEvent } from "@/lib/event-access";
import { buildDispositionGridPdfBuffer, toPdfSafeText } from "@/lib/pdf-schedule";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, props: Params) {
  const params = await props.params;
  try {
    const session = await getAppSession();
    if (!session.user) {
      return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
    }

    const allowed = await canReadEvent(session.user, params.id);
    if (!allowed) {
      return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const eventDayId = searchParams.get("eventDayId");
    const areaId = searchParams.get("areaId");

    if (!eventDayId) {
      return NextResponse.json({ error: "eventDayId fehlt" }, { status: 400 });
    }

    const event = await prisma.event.findFirst({
      where: { id: params.id },
      select: { name: true },
    });
    if (!event) {
      return NextResponse.json({ error: "Veranstaltung nicht gefunden" }, { status: 404 });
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
      },
    });

    if (!day) {
      return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
    }

    if (day.kind === DayDispositionKind.NO_DISPO) {
      return NextResponse.json({ error: "Für diesen Tag gibt es keine Disposition." }, { status: 400 });
    }

    if (areaId && areaId.length > 0 && !day.areas.some((a) => a.id === areaId)) {
      return NextResponse.json({ error: "Bereich nicht gefunden oder gehört nicht zu diesem Tag." }, { status: 404 });
    }

    const dateLine = format(day.date, "EEEE, d. MMMM yyyy", { locale: de });
    const areaLine =
      areaId && areaId.length > 0 ? day.areas.find((a) => a.id === areaId)?.name ?? null : null;
    const subtitle = areaLine ? `${dateLine} · ${areaLine}` : dateLine;

    const pdfBuffer = await buildDispositionGridPdfBuffer({
      title: event.name,
      subtitle,
      day,
      areaIdFilter: areaId,
    });

    const safeDate = format(day.date, "yyyy-MM-dd");
    const rawArea = areaLine ?? "Alle-Bereiche";
    const asciiArea = toPdfSafeText(rawArea)
      .replace(/[^\w\-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    const safeArea = asciiArea.length > 0 ? asciiArea : "Bereich";
    const filename = `Schichtplan-${safeDate}-${safeArea}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[dispo/pdf]", e);
    return NextResponse.json(
      { error: `PDF konnte nicht erzeugt werden: ${msg}` },
      { status: 500 },
    );
  }
}
