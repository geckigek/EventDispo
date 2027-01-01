import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { applyPlan, suggestPlan } from "@/lib/plan-suggest";
import { prisma } from "@/lib/prisma";
import { isPastDay } from "@/lib/shift-confirmation";

const postSchema = z.object({
  eventDayId: z.string().min(1),
  assignments: z
    .array(z.object({ slotId: z.string().min(1), volunteerId: z.string().min(1) }))
    .min(1)
    .max(2000),
});

type Params = { params: Promise<{ id: string }> };

/** Fehlerantwort, wenn für diesen Tag nicht geplant werden darf, sonst null. */
async function checkDay(eventId: string, eventDayId: string): Promise<NextResponse | null> {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await getWritableEvent(user, eventId))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const day = await prisma.eventDay.findFirst({ where: { id: eventDayId, eventId }, select: { date: true } });
  if (!day) return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  if (isPastDay(day.date)) return NextResponse.json({ error: "Dieser Tag ist schon vorbei." }, { status: 409 });
  return null;
}

/** Vorschlag für die freien Plätze eines Tages; speichert nichts. */
export async function GET(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkDay(id, eventDayId);
  if (denied) return denied;
  return NextResponse.json(await suggestPlan(id, eventDayId, searchParams.get("areaId")));
}

/** Übernimmt die von der Planung freigegebenen Einteilungen, ohne E-Mails zu verschicken. */
export async function POST(req: Request, props: Params) {
  const { id } = await props.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { eventDayId, assignments } = parsed.data;
  const denied = await checkDay(id, eventDayId);
  if (denied) return denied;

  const saved = await applyPlan(id, eventDayId, assignments);
  return NextResponse.json({ saved, skipped: assignments.length - saved });
}
