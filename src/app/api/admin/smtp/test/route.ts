import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUserId } from "@/lib/admin-session";
import { emailNote, escapeHtml, layoutEmail } from "@/lib/email-layout";
import { resolveSmtpConfig, sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  to: z.string().email().max(320),
});

export async function POST(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige E-Mail-Adresse." }, { status: 400 });
  }

  const cfg = await resolveSmtpConfig();
  if (!cfg) {
    return NextResponse.json(
      {
        error:
          "SMTP ist nicht vollständig konfiguriert (mindestens Host und Benutzername, inkl. gültigem Passwort oder .env).",
      },
      { status: 400 },
    );
  }

  const to = parsed.data.to.trim().toLowerCase();
  const inner = `
    <p>Dies ist eine <strong>Testmail</strong> von EventDispo. Der E-Mail-Versand funktioniert.</p>
    ${emailNote(`Host: ${escapeHtml(cfg.host)}<br/>Port: ${cfg.port}<br/>Verschlüsselung: ${escapeHtml(cfg.encryption)}`)}
  `;

  try {
    const result = await sendMail({
      to,
      subject: "EventDispo – Testmail",
      html: layoutEmail(inner, "Testmail"),
    });
    if (result.skipped) {
      return NextResponse.json(
        { error: "SMTP-Versand wurde nicht ausgeführt (Konfiguration prüfen)." },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true, message: "Testmail wurde versendet." });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unbekannter Fehler";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
