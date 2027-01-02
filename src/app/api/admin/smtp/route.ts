import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";
import { SMTP_ENCRYPTION_MODES } from "@/lib/smtp-encryption";
import { decryptSmtpPassword, encryptSmtpPassword } from "@/lib/smtp-password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encryptionEnum = z.enum(SMTP_ENCRYPTION_MODES);

const patchSchema = z.object({
  smtpHost: z.union([z.string().max(500), z.null()]).optional(),
  smtpPort: z.union([z.number().int().min(1).max(65535), z.null()]).optional(),
  smtpUser: z.union([z.string().max(320), z.null()]).optional(),
  smtpFrom: z.union([z.string().max(500), z.null()]).optional(),
  smtpEncryption: z.union([encryptionEnum, z.null()]).optional(),
  smtpPass: z.string().max(500).optional(),
  clearSmtpPass: z.boolean().optional(),
});

function trimOrNull(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === "" ? null : t;
}

export async function GET() {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return NextResponse.json({
    smtpHost: row?.smtpHost ?? "",
    smtpPort: row?.smtpPort ?? null,
    smtpUser: row?.smtpUser ?? "",
    smtpFrom: row?.smtpFrom ?? "",
    smtpEncryption: row?.smtpEncryption ?? null,
    smtpPassSet: !!(row?.smtpPass && row.smtpPass.length > 0),
    smtpPassUnreadable: !!row?.smtpPass && decryptSmtpPassword(row.smtpPass) === null,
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
  const data: Omit<Prisma.AppSettingsCreateInput, "id"> = {};

  if (d.smtpHost !== undefined) {
    data.smtpHost = trimOrNull(d.smtpHost);
  }
  if (d.smtpPort !== undefined) {
    data.smtpPort = d.smtpPort;
  }
  if (d.smtpUser !== undefined) {
    data.smtpUser = trimOrNull(d.smtpUser);
  }
  if (d.smtpFrom !== undefined) {
    data.smtpFrom = trimOrNull(d.smtpFrom);
  }
  if (d.smtpEncryption !== undefined) {
    data.smtpEncryption = d.smtpEncryption;
  }

  if (d.clearSmtpPass) {
    data.smtpPass = null;
  } else if (d.smtpPass !== undefined && d.smtpPass.length > 0) {
    data.smtpPass = encryptSmtpPassword(d.smtpPass);
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Keine Änderungen" }, { status: 400 });
  }

  const baseCreate: Prisma.AppSettingsCreateInput = {
    id: "default",
    menuLogoPath: null,
    faviconPath: null,
    smtpHost: null,
    smtpPort: null,
    smtpUser: null,
    smtpPass: null,
    smtpFrom: null,
    smtpEncryption: null,
  };

  await prisma.appSettings.upsert({
    where: { id: "default" },
    create: { ...baseCreate, ...data },
    update: data,
  });

  await logActivity({ action: "admin.settings", details: "E-Mail-Versand (SMTP)" });

  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return NextResponse.json({
    ok: true,
    smtpHost: row?.smtpHost ?? "",
    smtpPort: row?.smtpPort ?? null,
    smtpUser: row?.smtpUser ?? "",
    smtpFrom: row?.smtpFrom ?? "",
    smtpEncryption: row?.smtpEncryption ?? null,
    smtpPassSet: !!(row?.smtpPass && row.smtpPass.length > 0),
    smtpPassUnreadable: !!row?.smtpPass && decryptSmtpPassword(row.smtpPass) === null,
  });
}
