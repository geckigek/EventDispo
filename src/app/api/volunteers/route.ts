import { NextResponse } from "next/server";
import { z } from "zod";
import { AppPermission, Prisma } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { ageSchema } from "@/lib/age";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { byName, personNameShape, volunteerNameData } from "@/lib/person-name";
import { deleteVolunteers } from "@/lib/volunteer-delete";
import { autoLinkByEmail } from "@/lib/volunteer-link";

const createSchema = z.object({
  ...personNameShape,
  email: z.string().email().max(320).transform((s) => s.trim().toLowerCase()),
  phone: z.union([z.string().max(50), z.literal("")]).optional(),
});

export async function GET() {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const can = await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_VIEW);
  if (!can) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const [volunteers, total] = await Promise.all([
    prisma.volunteer.findMany({
      orderBy: byName,
      select: { id: true, firstName: true, lastName: true, fullName: true, email: true, phone: true, profile: { select: { age: true } } },
    }),
    prisma.volunteer.count(),
  ]);

  return NextResponse.json({
    volunteers: volunteers.map(({ profile, ...v }) => ({ ...v, age: profile?.age ?? null })),
    total,
  });
}

export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const can = await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_MANAGE);
  if (!can) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ungültige Daten", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const phone =
    parsed.data.phone === undefined || parsed.data.phone === ""
      ? null
      : parsed.data.phone.trim() || null;

  try {
    const volunteer = await prisma.volunteer.create({
      data: {
        ...volunteerNameData(parsed.data),
        email: parsed.data.email,
        phone,
      },
      select: { id: true, fullName: true, email: true, phone: true },
    });
    await logActivity({ action: "volunteer.created", person: volunteer });
    const linked = await prisma.$transaction((tx) => autoLinkByEmail(tx, volunteer.email));
    return NextResponse.json(
      {
        volunteer,
        message: linked ? "Helfer angelegt und mit dem Benutzerkonto verknüpft." : "Helfer angelegt.",
      },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Diese E-Mail-Adresse ist bereits im Helfer-Pool eingetragen." },
        { status: 409 },
      );
    }
    throw e;
  }
}

const ageUpdateSchema = z.object({ ids: z.array(z.string().min(1)).min(1).max(5000), age: ageSchema });

/** Setzt die Altersangabe für mehrere Personen auf einmal. */
export async function PATCH(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }
  if (!(await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_MANAGE))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const parsed = ageUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }
  const { age } = parsed.data;

  const count = await prisma.$transaction(async (tx) => {
    const found = await tx.volunteer.findMany({ where: { id: { in: parsed.data.ids } }, select: { id: true } });
    const ids = found.map((v) => v.id);
    await tx.volunteerProfile.createMany({ data: ids.map((volunteerId) => ({ volunteerId })), skipDuplicates: true });
    await tx.volunteerProfile.updateMany({ where: { volunteerId: { in: ids } }, data: { age } });
    return ids.length;
  });
  if (count > 0) {
    await logActivity({
      action: "volunteer.updated",
      details: `Altersangabe für ${count === 1 ? "1 Person" : `${count} Personen`}`,
    });
  }
  return NextResponse.json({
    message: count === 1 ? "Alter für 1 Person gespeichert." : `Alter für ${count} Personen gespeichert.`,
  });
}

const deleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(5000),
  /** Auch löschen, wenn jemand noch für kommende Schichten eingeteilt ist */
  confirmed: z.boolean().optional(),
});

export async function DELETE(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const can = await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_MANAGE);
  if (!can) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const parsed = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const result = await deleteVolunteers(parsed.data.ids, parsed.data.confirmed ?? false);
  if (result.status === "confirm") {
    return NextResponse.json(
      { error: "Einige Personen sind noch für Schichten eingeteilt.", affected: result.affected },
      { status: 409 },
    );
  }
  await logActivity({
    action: "volunteer.deleted",
    details: result.count === 1 ? "1 Person" : `${result.count} Personen`,
  });
  return NextResponse.json({
    message: result.count === 1 ? "1 Person gelöscht." : `${result.count} Personen gelöscht.`,
  });
}
