import { NextResponse } from "next/server";
import { z } from "zod";
import { DayDispositionKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { loadEventStructure, saveEventStructure } from "@/lib/event-structure";
import { areasSchema } from "@/lib/structure";

type Params = { params: Promise<{ id: string }> };

const putSchema = z.object({
  days: z
    .array(z.object({ id: z.string().min(1), version: z.string(), areas: areasSchema }))
    .min(1)
    .max(60),
  /** Bestätigt, dass eingeteilte Personen ihren Platz verlieren dürfen. */
  confirmed: z.boolean().optional(),
});

async function authorize(eventId: string) {
  const session = await getAppSession();
  if (!session.user) return { error: NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 }) };
  const event = await getWritableEvent(session.user, eventId);
  if (!event) return { error: NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 }) };
  return { event };
}

export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const auth = await authorize(params.id);
  if (auth.error) return auth.error;
  return NextResponse.json({ days: await loadEventStructure(params.id) });
}

export async function PUT(req: Request, props: Params) {
  const params = await props.params;
  const auth = await authorize(params.id);
  if (auth.error) return auth.error;

  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Struktur" }, { status: 400 });
  }
  const { days, confirmed } = parsed.data;

  const noDispo = await prisma.eventDay.count({
    where: { id: { in: days.map((d) => d.id) }, kind: DayDispositionKind.NO_DISPO },
  });
  if (noDispo > 0) {
    return NextResponse.json({ error: "Für einen der Tage ist keine Disposition vorgesehen." }, { status: 400 });
  }

  const result = await saveEventStructure(auth.event, days, confirmed ?? false);
  if (result.status === "changed") {
    return NextResponse.json(
      { error: "Die Struktur wurde inzwischen geändert. Bitte lade sie neu.", reload: true },
      { status: 409 },
    );
  }
  if (result.status === "confirm") {
    return NextResponse.json({ error: "Eingeteilte Personen betroffen", affected: result.affected }, { status: 409 });
  }
  return NextResponse.json({ days: await loadEventStructure(params.id), mailFailed: result.mailFailed });
}
