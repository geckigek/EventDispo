import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { isAdminOrPlanner } from "@/lib/event-access";
import { answerAuthorize, checkAuthorize, isMcpEnabled } from "@/lib/mcp-access";
import { prisma } from "@/lib/prisma";

const schema = z.object({ allow: z.boolean(), request: z.record(z.string(), z.string()) });

/** Antwort der angemeldeten Person auf der Zustimmungsseite. */
export async function POST(req: Request) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await isMcpEnabled()) || !isAdminOrPlanner(user)) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });

  const request = await checkAuthorize(parsed.data.request);
  if ("error" in request) return NextResponse.json(request, { status: 400 });
  const account = await prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
  if (parsed.data.allow) await logActivity({ action: "admin.ai_access", details: `Zugriff für „${request.clientName}“ erlaubt` });
  return NextResponse.json({ redirect: await answerAuthorize(request, parsed.data.allow ? account : null) });
}
