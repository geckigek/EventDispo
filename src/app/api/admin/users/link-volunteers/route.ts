import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";
import { autoLinkByEmail } from "@/lib/volunteer-link";

const postSchema = z.object({ userIds: z.array(z.string().min(1)).min(1).max(5000) });

/** Verknüpft die übergebenen Konten mit dem Helfer-Eintrag gleicher E-Mail (für bestehende Daten). */
export async function POST(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  }

  const users = await prisma.user.findMany({
    where: { id: { in: parsed.data.userIds } },
    select: { email: true },
  });
  let linked = 0;
  for (const { email } of users) {
    if (await prisma.$transaction((tx) => autoLinkByEmail(tx, email))) linked += 1;
  }
  if (linked > 0) await logActivity({ action: "admin.user_linked", details: `${linked} Konten mit gleicher E-Mail` });
  return NextResponse.json({ ok: true, linked });
}
