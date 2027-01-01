import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import { prisma } from "@/lib/prisma";
import type { SessionData } from "@/lib/session";
import { sessionOptions } from "@/lib/session";

/**
 * Das Cookie allein reicht nicht: Gelöschte Konten und Anmeldungen von vor einer Passwortänderung
 * gelten nicht mehr, und eine geänderte Rolle wirkt sofort.
 */
export async function getAppSession() {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  if (session.user) {
    const account = await prisma.user.findUnique({
      where: { id: session.user.userId },
      select: { role: true, sessionVersion: true },
    });
    if (account && account.sessionVersion === (session.user.sessionVersion ?? 0)) {
      session.user.role = account.role;
    } else {
      session.user = undefined;
    }
  }
  return session;
}
