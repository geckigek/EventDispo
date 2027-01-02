import { NextResponse } from "next/server";
import { z } from "zod";
import { SystemRole } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/role-labels";
import { getAdminUserId } from "@/lib/admin-session";
import { joinName, personNameShape, userNameData, volunteerNameData } from "@/lib/person-name";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const patchSchema = z.union([z.object({ role: z.nativeEnum(SystemRole) }).strict(), z.object(personNameShape).strict()]);

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, props: Params) {
  const params = await props.params;
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id: params.id } });
  if (!target) {
    return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
  }

  if ("lastName" in parsed.data) {
    const name = parsed.data;
    // Ein verknüpfter Helfer-Eintrag heißt immer wie das Konto.
    await prisma.$transaction([
      prisma.user.update({ where: { id: target.id }, data: userNameData(name) }),
      prisma.volunteer.updateMany({ where: { userId: target.id }, data: volunteerNameData(name) }),
    ]);
    await logActivity({ action: "admin.user_updated", account: joinName(name), details: `Bisheriger Name: ${target.name}` });
    return NextResponse.json({ ok: true });
  }

  const newRole = parsed.data.role;

  if (target.role === SystemRole.ADMIN && newRole !== SystemRole.ADMIN) {
    const adminCount = await prisma.user.count({ where: { role: SystemRole.ADMIN } });
    if (adminCount <= 1) {
      return NextResponse.json(
        { error: "Der letzte Administrator kann nicht heruntergestuft werden." },
        { status: 400 },
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: params.id },
    data: { role: newRole },
    select: { id: true, email: true, name: true, role: true, phone: true, createdAt: true },
  });

  if (target.role !== newRole) {
    await logActivity({
      action: "admin.user_updated",
      account: target.name,
      details: `Rolle: ${ROLE_LABELS[target.role]} → ${ROLE_LABELS[newRole]}`,
    });
  }
  return NextResponse.json({ ok: true, user: updated });
}
