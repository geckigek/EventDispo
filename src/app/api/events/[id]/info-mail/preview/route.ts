import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { calendarFiles, loadInfoMailPeople, renderInfoMail } from "@/lib/info-mail";
import { infoMailSchema } from "@/lib/info-mail-text";
import { loadMailLogo } from "@/lib/mail-logo";
import { planFileName } from "@/lib/pdf-day";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  text: infoMailSchema,
  /** Bisher gezeigte Person, damit sie beim Tippen nicht wechselt */
  personId: z.string().optional(),
  /** Eine andere als personId auslosen */
  other: z.boolean().optional(),
  planDayIds: z.array(z.string()).max(60),
  fileNames: z.array(z.string().max(300)).max(20),
});

type Params = { params: Promise<{ id: string }> };

/** Infomail, wie sie eine zufällig ausgewählte eingeteilte Person bekäme. Verschickt und speichert nichts. */
export async function POST(req: Request, props: Params) {
  const { id } = await props.params;
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const event = await getWritableEvent(user, id);
  if (!event) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte prüfe Betreff und Textlängen." }, { status: 400 });
  const { text, personId, other, planDayIds, fileNames } = parsed.data;

  const { recipients } = await loadInfoMailPeople(id);
  const pool = other && recipients.length > 1 ? recipients.filter((p) => p.id !== personId) : recipients;
  if (pool.length === 0) {
    return NextResponse.json({ error: "Noch hat niemand eine Schicht zugesagt." }, { status: 409 });
  }
  const person = (!other && pool.find((p) => p.id === personId)) || pool[randomInt(pool.length)];

  const [logo, days] = await Promise.all([
    loadMailLogo(),
    prisma.eventDay.findMany({ where: { eventId: id, id: { in: planDayIds } }, orderBy: { date: "asc" } }),
  ]);
  const documents = [...days.map((d) => planFileName(d.date)), ...fileNames];
  const html = renderInfoMail({
    event,
    text,
    person,
    colors: logo.colors,
    logo: logo.png && { ...logo, src: `data:image/png;base64,${logo.png.toString("base64")}` },
    documents,
  });
  return NextResponse.json({
    html,
    person: { id: person.id, name: person.fullName },
    attachments: [...calendarFiles(event.name, person).map((f) => f.filename), ...documents],
  });
}
