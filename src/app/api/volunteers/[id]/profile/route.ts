import { NextResponse } from "next/server";
import { z } from "zod";
import { AppPermission } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { ageSchema } from "@/lib/age";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { loadPastShifts } from "@/lib/station-history";
import { stationsByName } from "@/lib/stations";
import { listTags, withKnownSpelling } from "@/lib/tag-list";
import { tagsSchema } from "@/lib/tags";

type Params = { params: Promise<{ id: string }> };

async function denied(permission: AppPermission) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (await roleHasPermission(user.role, permission)) return null;
  return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
}

export async function GET(_req: Request, props: Params) {
  const error = await denied(AppPermission.VOLUNTEERS_POOL_VIEW);
  if (error) return error;
  const { id } = await props.params;
  const volunteer = await prisma.volunteer.findUnique({
    where: { id },
    select: { profile: true, stationWishes: { select: { stationId: true, likes: true } } },
  });
  if (!volunteer) return NextResponse.json({ error: "Helfer nicht gefunden" }, { status: 404 });

  const [stations, past, knownTags] = await Promise.all([
    prisma.station.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, minAge: true } }),
    loadPastShifts(id),
    listTags(),
  ]);
  const catalog = await stationsByName(past.map((p) => p.label));
  const history = new Map<string, { station: string; count: number; last: string }>();
  for (const p of past) {
    const name = catalog.get(p.key)?.name ?? p.label;
    const entry = history.get(name);
    if (entry) entry.count += 1;
    else history.set(name, { station: name, count: 1, last: p.date.toISOString() });
  }
  return NextResponse.json({
    age: volunteer.profile?.age ?? null,
    tags: volunteer.profile?.tags ?? [],
    knownTags,
    wishes: volunteer.stationWishes,
    stations,
    history: Array.from(history.values()),
  });
}

const putSchema = z.object({
  age: ageSchema,
  /** Fehlt die Angabe, bleiben die Tags unverändert. */
  tags: tagsSchema.optional(),
  wishes: z
    .array(z.object({ stationId: z.string().min(1), likes: z.boolean() }))
    .max(500)
    .refine((w) => new Set(w.map((x) => x.stationId)).size === w.length),
});

export async function PUT(req: Request, props: Params) {
  const error = await denied(AppPermission.VOLUNTEERS_POOL_MANAGE);
  if (error) return error;
  const { id } = await props.params;
  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { age, wishes } = parsed.data;
  const tags = parsed.data.tags && (await withKnownSpelling(parsed.data.tags));

  const saved = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<unknown[]>`SELECT "id" FROM "Volunteer" WHERE "id" = ${id} FOR UPDATE`;
    if (rows.length === 0) return false;
    await tx.volunteerProfile.upsert({ where: { volunteerId: id }, create: { volunteerId: id, age, tags }, update: { age, tags } });
    // Inzwischen gelöschte Stationen stillschweigend auslassen.
    const existing = await tx.station.findMany({ where: { id: { in: wishes.map((w) => w.stationId) } }, select: { id: true } });
    const ids = new Set(existing.map((s) => s.id));
    await tx.volunteerStationWish.deleteMany({ where: { volunteerId: id } });
    await tx.volunteerStationWish.createMany({
      data: wishes.filter((w) => ids.has(w.stationId)).map((w) => ({ volunteerId: id, ...w })),
    });
    return true;
  });
  if (!saved) return NextResponse.json({ error: "Helfer nicht gefunden" }, { status: 404 });
  await logActivity({ action: "volunteer.updated", personId: id, details: "Profil und Wünsche" });
  return NextResponse.json({ message: "Profil gespeichert." });
}
