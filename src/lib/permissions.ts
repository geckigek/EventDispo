import { AppPermission, SystemRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ALL_APP_PERMISSIONS } from "@/lib/app-permission";

export async function roleHasPermission(
  role: SystemRole,
  permission: AppPermission,
): Promise<boolean> {
  if (role === SystemRole.ADMIN) return true;
  const found = await prisma.rolePermission.findUnique({
    where: { role_permission: { role, permission } },
  });
  return !!found;
}

export async function listPermissionsForRole(role: SystemRole): Promise<AppPermission[]> {
  if (role === SystemRole.ADMIN) return [...ALL_APP_PERMISSIONS];
  const rows = await prisma.rolePermission.findMany({
    where: { role },
    select: { permission: true },
  });
  return rows.map((r) => r.permission);
}
