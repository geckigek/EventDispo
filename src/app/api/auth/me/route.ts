import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { listPermissionsForRole } from "@/lib/permissions";
import { version } from "../../../../../package.json";

export async function GET() {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ user: null });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.userId },
    select: { id: true, email: true, name: true, role: true, phone: true },
  });

  if (!user) {
    return NextResponse.json({ user: null });
  }

  const permissions = await listPermissionsForRole(user.role);

  return NextResponse.json({
    user: { ...user, permissions },
    version,
  });
}
