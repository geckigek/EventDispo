import { NextResponse } from "next/server";
import { AppPermission, SystemRole } from "@prisma/client";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/role-labels";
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
  const previous = await prisma.rolePermission.findMany();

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

  const before = new Set(previous.map((p) => `${p.role} ${p.permission}`));
  const changes = CONFIGURABLE_ROLES.flatMap((role) => {
    const now = new Set(matrix[role] ?? []);
    return ALL_APP_PERMISSIONS.filter((p) => now.has(p) !== before.has(`${role} ${p}`)).map(
      (p) => `${ROLE_LABELS[role]}: „${PERMISSION_LABELS[p]}“ ${now.has(p) ? "erlaubt" : "entzogen"}`,
    );
  });
  if (changes.length > 0) await logActivity({ action: "admin.permissions", details: changes.join("\n") });

  return NextResponse.json({ ok: true, message: "Berechtigungen gespeichert." });
}
