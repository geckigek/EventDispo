import { NextResponse, after } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/ip";
import { loginSucceeded, startLoginAttempt } from "@/lib/login-limit";
import { verifyAgainstDummy, verifyPassword } from "@/lib/password";
import { waitText } from "@/lib/rate-limit";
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
    return NextResponse.json(
      { error: `Zu viele Anmeldeversuche. Bitte warte ${waitText(waitSeconds)} und versuche es dann erneut.` },
      { status: 429, headers: { "Retry-After": String(waitSeconds) } },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const { password } = parsed.data;
  const ok = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDummy(password);
  if (!user || !ok) {
    // Erst nach der Antwort, sonst verrät die Dauer, ob es das Konto gibt. Unbekannte Adressen werden nicht
    // festgehalten: Dort landen auch Tippfehler und versehentlich eingegebene Passwörter.
    if (user) after(() => logActivity({ action: "auth.login_failed", actor: "unknown", account: user.name }));
    return NextResponse.json({ error: "E-Mail oder Passwort ungültig" }, { status: 401 });
  }

  loginSucceeded(email, ip);

  const session = await getAppSession();
  session.user = { userId: user.id, role: user.role, sessionVersion: user.sessionVersion };
  await session.save();
  await logActivity({ action: "auth.login", actor: { userId: user.id } });

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}
