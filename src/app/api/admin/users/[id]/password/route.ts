import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";
import { clearLoginAttempts } from "@/lib/login-limit";
import { hashPassword } from "@/lib/password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const putSchema = z.object({ password: z.string().min(8).max(200) });

type Params = { params: Promise<{ id: string }> };

/** Setzt ein neues Passwort und beendet alle bestehenden Anmeldungen des Kontos. */
export async function PUT(req: Request, props: Params) {
  const { id } = await props.params;
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }
  if (id === adminId) {
    return NextResponse.json({ error: "Dein eigenes Passwort änderst du unter „Mein Konto“." }, { status: 400 });
  }

  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Das Passwort muss mindestens 8 Zeichen haben." }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { email: true, name: true } });
  if (!target) {
    return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash, sessionVersion: { increment: 1 } } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: id } }),
  ]);
  clearLoginAttempts(target.email);
  await logActivity({ action: "admin.user_password", account: target.name });
  return NextResponse.json({ ok: true });
}
