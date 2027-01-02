import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAdminUserId } from "@/lib/admin-session";
import { prisma } from "@/lib/prisma";

const schema = z.object({ enabled: z.boolean() });

export async function PATCH(req: Request) {
  if (!(await getAdminUserId())) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const data = { mcpEnabled: parsed.data.enabled };
  await prisma.appSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  await logActivity({
    action: "admin.settings",
    details: parsed.data.enabled ? "KI-Anbindung eingeschaltet" : "KI-Anbindung ausgeschaltet",
  });
  return NextResponse.json({ ok: true });
}
