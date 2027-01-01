import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/ip";
import { loginSucceeded, startLoginAttempt } from "@/lib/login-limit";
import { verifyAgainstDummy, verifyPassword } from "@/lib/password";
import { getAppSession } from "@/lib/api-session";

const bodySchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Eingabe" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const ip = clientIp(req);
  const waitSeconds = startLoginAttempt(email, ip);
  if (waitSeconds !== null) {
    const minutes = Math.ceil(waitSeconds / 60);
    return NextResponse.json(
      {
        error: `Zu viele Anmeldeversuche. Bitte warte ${minutes === 1 ? "eine Minute" : `${minutes} Minuten`} und versuche es dann erneut.`,
      },
      { status: 429, headers: { "Retry-After": String(waitSeconds) } },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const { password } = parsed.data;
  const ok = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDummy(password);
  if (!user || !ok) {
    return NextResponse.json({ error: "E-Mail oder Passwort ungültig" }, { status: 401 });
  }

  loginSucceeded(email, ip);

  const session = await getAppSession();
  session.user = { userId: user.id, role: user.role, sessionVersion: user.sessionVersion };
  await session.save();

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}
