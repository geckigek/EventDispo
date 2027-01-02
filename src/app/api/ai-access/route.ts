import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { isAdminOrPlanner } from "@/lib/event-access";
import { createAccessKey, isMcpEnabled, KEY_DAYS } from "@/lib/mcp-access";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  days: z.number().refine((d) => (KEY_DAYS as readonly number[]).includes(d)),
});

/** Erzeugt einen Schlüssel für das eigene Konto. */
export async function POST(req: Request) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await isMcpEnabled()) || !isAdminOrPlanner(user)) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte einen Namen angeben." }, { status: 400 });
  const account = await prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
  if ((await prisma.mcpAccess.count({ where: { userId: account.id } })) >= 50) {
    return NextResponse.json({ error: "Zu viele Zugänge. Trenne zuerst nicht mehr benötigte." }, { status: 409 });
  }
  const key = await createAccessKey(account, parsed.data.name, parsed.data.days);
  await logActivity({ action: "admin.ai_access", details: `Zugang „${parsed.data.name}“ angelegt` });
  return NextResponse.json({ key }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
