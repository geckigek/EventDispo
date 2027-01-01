import { after, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, isPrivateAddress, networkKey } from "@/lib/ip";
import { resolveSmtpConfig } from "@/lib/mail";
import { sendPasswordResetMail } from "@/lib/password-reset";
import { countAttempt, waitText } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_MAILS_PER_ACCOUNT = 3;
const MAX_REQUESTS_PER_ADDRESS = 20;

const bodySchema = z.object({ email: z.string().trim().toLowerCase().email().max(320) });

/** Die Antwort ist immer gleich, damit sie nicht verrät, ob es ein Konto zu der Adresse gibt. */
export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Bitte gib eine gültige E-Mail-Adresse ein." }, { status: 400 });
  }

  const ip = clientIp(req);
  if (!isPrivateAddress(ip)) {
    const wait = countAttempt([{ key: `vergessen-adresse|${networkKey(ip)}`, max: MAX_REQUESTS_PER_ADDRESS }]);
    if (wait !== null) {
      return NextResponse.json(
        { error: `Zu viele Anfragen. Bitte warte ${waitText(wait)} und versuche es dann erneut.` },
        { status: 429, headers: { "Retry-After": String(wait) } },
      );
    }
  }

  if (!(await resolveSmtpConfig())) {
    return NextResponse.json(
      { error: "Der E-Mail-Versand ist nicht eingerichtet. Bitte wende dich an die Administration." },
      { status: 503 },
    );
  }

  const { email } = parsed.data;
  // Ohne Hinweis, sonst ließe sich erkennen, dass schon jemand für diese Adresse angefragt hat.
  if (countAttempt([{ key: `vergessen-konto|${email}`, max: MAX_MAILS_PER_ACCOUNT }]) === null) {
    // Erst nach der Antwort senden, sonst verrät die Dauer, ob es das Konto gibt.
    after(() =>
      sendPasswordResetMail(email).catch((e) => {
        console.error("[passwort-vergessen]", e instanceof Error ? e.message : e);
      }),
    );
  }
  return NextResponse.json({ ok: true });
}
