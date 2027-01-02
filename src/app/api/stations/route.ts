import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { minAgeSchema } from "@/lib/age";
import { requireEventCreator } from "@/lib/event-templates";
import { prisma } from "@/lib/prisma";
import { isDuplicate, listStations, listUnassignedNames, stationKey } from "@/lib/stations";

export async function GET() {
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const [stations, unassigned] = await Promise.all([listStations(), listUnassignedNames()]);
  return NextResponse.json({ stations, unassigned });
}

const postSchema = z.object({ name: z.string().trim().min(1).max(200), minAge: minAgeSchema });

export async function POST(req: Request) {
  const auth = await requireEventCreator();
  if (auth.error) return auth.error;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte einen Namen angeben." }, { status: 400 });
  const { name, minAge } = parsed.data;
  try {
    const station = await prisma.station.create({
      data: { name, minAge, names: { create: { key: stationKey(name), label: name } } },
    });
    await logActivity({ action: "catalog.station_saved", details: `„${name}“ angelegt` });
    return NextResponse.json({ id: station.id }, { status: 201 });
  } catch (e) {
    if (!isDuplicate(e)) throw e;
    return NextResponse.json({ error: `„${name}“ gehört schon zu einer Station.` }, { status: 409 });
  }
}
