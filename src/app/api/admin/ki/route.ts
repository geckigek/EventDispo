import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAdminUserId } from "@/lib/admin-session";
import { prisma } from "@/lib/prisma";

const schema = z
  .strictObject({ enabled: z.boolean(), canApply: z.boolean(), canSend: z.boolean() })
  .partial()
  .refine((s) => Object.keys(s).length === 1);

const LABELS = {
  enabled: "KI-Anbindung",
  canApply: "KI darf Vorschläge übernehmen",
  canSend: "KI darf Anfragen verschicken",
};

export async function PATCH(req: Request) {
  if (!(await getAdminUserId())) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { enabled, canApply, canSend } = parsed.data;
  const data = { mcpEnabled: enabled, mcpCanApply: canApply, mcpCanSend: canSend };
  await prisma.appSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  const [[key, on]] = Object.entries(parsed.data) as [keyof typeof LABELS, boolean][];
  await logActivity({ action: "admin.settings", details: `${LABELS[key]}: ${on ? "ein" : "aus"}` });
  return NextResponse.json({ ok: true });
}
