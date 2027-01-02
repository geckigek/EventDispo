import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";
import { linkUserToVolunteer } from "@/lib/volunteer-link";

const putSchema = z.object({ volunteerId: z.string().min(1).nullable() });

type Params = { params: Promise<{ id: string }> };

/** Verknüpfung von Hand setzen oder (volunteerId: null) lösen. */
export async function PUT(req: Request, props: Params) {
  const params = await props.params;
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const { volunteerId } = parsed.data;
  if (volunteerId === null) {
    const previous = await prisma.volunteer.findUnique({ where: { userId: params.id } });
    await prisma.volunteer.updateMany({ where: { userId: params.id }, data: { userId: null } });
    if (previous) await logActivity({ action: "admin.user_unlinked", person: previous });
    return NextResponse.json({ ok: true });
  }

  const linked = await prisma.$transaction((tx) => linkUserToVolunteer(tx, params.id, volunteerId));
  if (!linked) {
    return NextResponse.json(
      { error: "Konto oder Helfer-Eintrag wurde nicht gefunden oder ist bereits verknüpft." },
      { status: 409 },
    );
  }
  await logActivity({ action: "admin.user_linked", personId: volunteerId });
  return NextResponse.json({ ok: true });
}
