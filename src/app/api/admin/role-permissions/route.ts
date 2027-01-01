import { NextResponse } from "next/server";
import { AppPermission, SystemRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";
import {
  ALL_APP_PERMISSIONS,
  CONFIGURABLE_ROLES,
  PERMISSION_LABELS,
  type ConfigurableRole,
} from "@/lib/app-permission";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const configurableRoleSchema = z.enum(
  CONFIGURABLE_ROLES as unknown as [ConfigurableRole, ...ConfigurableRole[]],
);

const matrixSchema = z.partialRecord(configurableRoleSchema, z.array(z.nativeEnum(AppPermission)));

export async function GET() {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const matrix: Record<string, string[]> = {};
  for (const role of CONFIGURABLE_ROLES) {
    const rows = await prisma.rolePermission.findMany({
      where: { role: role as SystemRole },
      select: { permission: true },
    });
    matrix[role] = rows.map((r) => r.permission);
  }

  return NextResponse.json({
    matrix,
    permissionLabels: PERMISSION_LABELS,
    allPermissions: ALL_APP_PERMISSIONS,
  });
}

export async function PATCH(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = z.object({ matrix: matrixSchema }).safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const { matrix } = parsed.data;

  await prisma.$transaction(async (tx) => {
    for (const role of CONFIGURABLE_ROLES) {
      await tx.rolePermission.deleteMany({ where: { role: role as SystemRole } });
      const perms = matrix[role] ?? [];
      const unique = Array.from(new Set(perms));
      if (unique.length > 0) {
        await tx.rolePermission.createMany({
          data: unique.map((permission) => ({
            role: role as SystemRole,
            permission,
          })),
        });
      }
    }
  });

  return NextResponse.json({ ok: true, message: "Berechtigungen gespeichert." });
}
