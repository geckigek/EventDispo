import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { prisma } from "@/lib/prisma";
import { isPastDay } from "@/lib/shift-confirmation";

/** Fehlerantwort, wenn die angemeldete Person für diesen Tag nicht planen darf, sonst null. */
export async function checkPlanDay(eventId: string, eventDayId: string): Promise<NextResponse | null> {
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
