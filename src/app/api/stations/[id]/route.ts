import { NextResponse } from "next/server";
import { z } from "zod";
import { minAgeSchema } from "@/lib/age";
import { requireEventCreator } from "@/lib/event-templates";
import { prisma } from "@/lib/prisma";
import { isDuplicate, stationKey } from "@/lib/stations";
import { withKnownSpelling } from "@/lib/tag-list";
import { tagsSchema } from "@/lib/tags";

type Params = { params: Promise<{ id: string }> };

const name = z.string().trim().min(1).max(200);
const patchSchema = z.union([
  z.object({ minAge: minAgeSchema }).strict(),
  z.object({ name }).strict(),
  z.object({ tags: tagsSchema }).strict(),
  z.object({ addName: name }).strict(),
  z.object({ removeKey: z.string().min(1) }).strict(),
]);

export async function PATCH(req: Request, props: Params) {
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const { id } = await props.params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const change = parsed.data;

  if (!(await prisma.station.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ error: "Station nicht gefunden" }, { status: 404 });
  }
  try {
    if ("removeKey" in change) {
      await prisma.stationName.deleteMany({ where: { key: change.removeKey, stationId: id } });
    } else if ("addName" in change) {
      await prisma.stationName.create({ data: { key: stationKey(change.addName), label: change.addName, stationId: id } });
    } else if ("tags" in change) {
      await prisma.station.update({ where: { id }, data: { tags: await withKnownSpelling(change.tags) } });
    } else {
      await prisma.station.update({ where: { id }, data: change });
    }
  } catch (e) {
    if (!isDuplicate(e)) throw e;
    return NextResponse.json({ error: "Dieser Name gehört schon zu einer Station." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

/** Entfernt auch die Wünsche zur Station. Schichtpläne bleiben unverändert. */
export async function DELETE(_req: Request, props: Params) {
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const { id } = await props.params;
  await prisma.station.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
