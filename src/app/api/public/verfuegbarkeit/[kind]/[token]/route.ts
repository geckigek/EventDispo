import { format } from "date-fns";
import { de } from "date-fns/locale";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { windowLabel } from "@/lib/availability";
import { AVAILABILITY_KINDS, loadAvailabilityLink } from "@/lib/availability-link";
import { prisma } from "@/lib/prisma";
import { countAttempt, waitText } from "@/lib/rate-limit";
import { mailPlannerAvailable } from "@/lib/shift-mails";

type Params = { params: Promise<{ kind: string; token: string }> };

const MAX_CHANGES = 10;
const kindSchema = z.enum(AVAILABILITY_KINDS);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();
const putSchema = z.object({
  days: z
    .array(z.object({ id: z.string().min(1), fromTime: time, toTime: time }))
    .max(100)
    .refine((days) => new Set(days.map((d) => d.id)).size === days.length),
  note: z.string().trim().max(300),
});

const dayLabel = (date: Date) => format(date, "EEEE, d. MMMM yyyy", { locale: de });

async function load(props: Params) {
  const { kind, token } = await props.params;
  const parsed = kindSchema.safeParse(kind);
  return parsed.success ? loadAvailabilityLink(parsed.data, token) : null;
}

const notFound = () => NextResponse.json({ error: "Link ungültig" }, { status: 404 });

export async function GET(_req: Request, props: Params) {
  const link = await load(props);
  if (!link) return notFound();
  return NextResponse.json({
    days: link.days.map((d) => ({
      id: d.id,
      label: dayLabel(d.date),
      window: d.availabilities[0] ? { fromTime: d.availabilities[0].fromTime, toTime: d.availabilities[0].toTime } : null,
    })),
    note: link.days.find((d) => d.availabilities[0]?.note)?.availabilities[0].note ?? "",
  });
}

/** Ersetzt die Angaben der Person für die kommenden Tage dieser Veranstaltung. */
export async function PUT(req: Request, props: Params) {
  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte prüfe deine Angaben." }, { status: 400 });
  const link = await load(props);
  if (!link) return notFound();

  const windows = new Map(parsed.data.days.map((d) => [d.id, d]));
  const chosen = link.days.filter((d) => windows.has(d.id));
  if (chosen.length !== windows.size) {
    return NextResponse.json({ error: "Die Tage haben sich geändert. Bitte lade die Seite neu." }, { status: 409 });
  }
  if (parsed.data.days.some((d) => d.fromTime && d.toTime && d.fromTime === d.toTime)) {
    return NextResponse.json({ error: "Beginn und Ende dürfen nicht gleich sein." }, { status: 400 });
  }

  const { eventId, volunteerId, volunteerName } = link;
  const wait = countAttempt([{ key: `verfuegbarkeit|${eventId}|${volunteerId}`, max: MAX_CHANGES }]);
  if (wait !== null) {
    return NextResponse.json(
      { error: `Zu viele Änderungen. Bitte warte ${waitText(wait)} und versuche es dann erneut.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }

  const note = parsed.data.note || null;
  await prisma.$transaction(async (tx) => {
    // Sperre, damit ein Doppelklick nicht zweimal einträgt.
    await tx.$queryRaw`SELECT "id" FROM "Volunteer" WHERE "id" = ${volunteerId} FOR UPDATE`;
    await tx.eventAvailability.deleteMany({ where: { volunteerId, eventDayId: { in: link.days.map((d) => d.id) } } });
    await tx.eventAvailability.createMany({
      data: parsed.data.days.map(({ id, fromTime, toTime }) => ({ eventDayId: id, volunteerId, fromTime, toTime, note })),
    });
  });

  if (chosen.length > 0) {
    const times = chosen.map((d) => `${dayLabel(d.date)}: ${windowLabel(windows.get(d.id)!)}`);
    const person = { id: volunteerId, fullName: volunteerName };
    await logActivity({ action: "shift.availability", actor: { volunteer: person }, eventId, person, details: times.join("\n") });
    await mailPlannerAvailable(eventId, volunteerName, times, note);
  }
  return NextResponse.json({ ok: true });
}
