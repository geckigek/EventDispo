import { NextResponse } from "next/server";
import { z } from "zod";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { EventLifecycleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { shouldSetSchedulesSentAfterAnnounce } from "@/lib/event-lifecycle";
import { escapeHtml, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import { buildDispositionGridPdfBuffer } from "@/lib/pdf-schedule";

const bodySchema = z.object({
  subject: z.string().min(1),
  htmlBody: z.string().min(1),
  eventDayId: z.string().optional(),
  extraAttachments: z
    .array(
      z.object({
        filename: z.string(),
        base64: z.string(),
        contentType: z.string().optional(),
      }),
    )
    .optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const writable = await getWritableEvent(session.user, params.id);
  if (!writable) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  if (writable.lifecycleStatus !== EventLifecycleStatus.PLANNING_COMPLETE) {
    return NextResponse.json(
      {
        error:
          "Rundmail mit Schichtplan nur bei Status „Planung abgeschlossen“. Bitte zuerst die Anmeldung schließen.",
      },
      { status: 400 },
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const assignmentRows = await prisma.assignment.findMany({
    where: {
      volunteerId: { not: null },
      shiftSlot: {
        shift: {
          task: {
            area: {
              eventDay: { eventId: params.id },
            },
          },
        },
      },
    },
    select: { volunteerId: true },
    distinct: ["volunteerId"],
  });
  const volIds = assignmentRows.map((r) => r.volunteerId).filter((id): id is string => !!id);
  const roster = await prisma.volunteer.findMany({
    where: { id: { in: volIds } },
  });

  let pdfBuffer: Buffer | null = null;
  if (parsed.data.eventDayId) {
    const day = await prisma.eventDay.findFirst({
      where: { id: parsed.data.eventDayId, eventId: params.id },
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
                      include: { assignment: { include: { volunteer: true } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (day) {
      const subtitle = format(day.date, "EEEE, d. MMMM yyyy", { locale: de });
      pdfBuffer = await buildDispositionGridPdfBuffer({
        title: writable.name,
        subtitle,
        day,
        areaIdFilter: null,
      });
    }
  }

  const extra =
    parsed.data.extraAttachments?.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.base64, "base64"),
      contentType: a.contentType,
    })) ?? [];

  const attachments = [
    ...(pdfBuffer
      ? [{ filename: "Schichtplan.pdf", content: pdfBuffer, contentType: "application/pdf" as const }]
      : []),
    ...extra,
  ];

  let sent = 0;
  for (const r of roster) {
    const html = layoutEmail(`<p>Hallo ${escapeHtml(r.fullName)},</p>${parsed.data.htmlBody}`, parsed.data.subject);
    await sendMail({
      to: r.email,
      subject: parsed.data.subject,
      html,
      attachments: attachments.length ? attachments : undefined,
    });
    sent += 1;
  }

  if (sent > 0 && shouldSetSchedulesSentAfterAnnounce(writable.lifecycleStatus)) {
    await prisma.event.update({
      where: { id: params.id },
      data: { lifecycleStatus: EventLifecycleStatus.SCHEDULES_SENT },
    });
  }

  return NextResponse.json({ ok: true, recipients: sent, pdfAttached: !!pdfBuffer });
}
