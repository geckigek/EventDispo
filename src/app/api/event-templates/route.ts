import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getWritableEvent } from "@/lib/event-access";
import { loadTemplateDays } from "@/lib/event-structure";
import { requireEventCreator } from "@/lib/event-templates";

const postSchema = z.object({
  name: z.string().trim().min(1).max(200),
  eventId: z.string().min(1),
  /** Eine gleichnamige Vorlage ersetzen */
  replace: z.boolean().optional(),
});

/** Speichert den Aufbau einer Veranstaltung als Vorlage. */
export async function POST(req: Request) {
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte einen Namen angeben." }, { status: 400 });
  const { name, eventId, replace } = parsed.data;

  const event = await getWritableEvent(auth.user, eventId);
  if (!event) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });

  const data = {
    startWeekday: event.startDate.getUTCDay(),
    days: (await loadTemplateDays(eventId)) as Prisma.InputJsonValue,
  };
  if (replace) {
    await prisma.eventTemplate.upsert({ where: { name }, create: { name, ...data }, update: data });
    await logActivity({ action: "catalog.template_saved", details: `„${name}“ ersetzt` });
    return NextResponse.json({ ok: true });
  }
  try {
    await prisma.eventTemplate.create({ data: { name, ...data } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: `Die Vorlage „${name}“ gibt es schon.`, exists: true }, { status: 409 });
    }
    throw e;
  }
  await logActivity({ action: "catalog.template_saved", details: `„${name}“ angelegt` });
  return NextResponse.json({ ok: true }, { status: 201 });
}
