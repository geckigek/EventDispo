import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { requireEventCreator, toTemplateData } from "@/lib/event-templates";
import { areasSchema, copyAreas } from "@/lib/structure";

type Params = { params: Promise<{ templateId: string }> };

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  /** Aufbau je Tag, in der Reihenfolge der Vorlage */
  days: z.array(areasSchema).optional(),
});

export async function PATCH(req: Request, props: Params) {
  const params = await props.params;
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });

  const row = await prisma.eventTemplate.findUnique({ where: { id: params.templateId } });
  if (!row) return NextResponse.json({ error: "Diese Vorlage gibt es nicht mehr." }, { status: 404 });
  const { name, days: areas } = parsed.data;
  const { days } = toTemplateData(row);
  if (areas && areas.length !== days.length) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  try {
    await prisma.eventTemplate.update({
      where: { id: row.id },
      data: {
        name,
        ...(areas && { days: days.map((d, i) => ({ ...d, areas: copyAreas(areas[i]) })) as Prisma.InputJsonValue }),
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: `Die Vorlage „${name}“ gibt es schon.` }, { status: 409 });
    }
    throw e;
  }
  await logActivity({ action: "catalog.template_saved", details: `„${name ?? row.name}“` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, props: Params) {
  const params = await props.params;
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const row = await prisma.eventTemplate.findUnique({ where: { id: params.templateId }, select: { name: true } });
  await prisma.eventTemplate.deleteMany({ where: { id: params.templateId } });
  if (row) await logActivity({ action: "catalog.template_deleted", details: `„${row.name}“` });
  return NextResponse.json({ ok: true });
}
