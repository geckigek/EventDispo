import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const patchSchema = z.object({
  menuLogoPath: z.string().max(500).nullable().optional(),
  faviconPath: z.string().max(500).nullable().optional(),
});

export async function GET() {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return NextResponse.json({
    menuLogoPath: row?.menuLogoPath ?? "",
    faviconPath: row?.faviconPath ?? "",
  });
}

export async function PATCH(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const d = parsed.data;
  await prisma.appSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      menuLogoPath: d.menuLogoPath === undefined ? null : d.menuLogoPath,
      faviconPath: d.faviconPath === undefined ? null : d.faviconPath,
    },
    update: {
      ...(d.menuLogoPath !== undefined ? { menuLogoPath: d.menuLogoPath } : {}),
      ...(d.faviconPath !== undefined ? { faviconPath: d.faviconPath } : {}),
    },
  });

  await logActivity({ action: "admin.settings", details: "Branding" });

  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return NextResponse.json({
    ok: true,
    menuLogoPath: row?.menuLogoPath ?? "",
    faviconPath: row?.faviconPath ?? "",
  });
}
