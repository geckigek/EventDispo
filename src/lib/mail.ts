import { existsSync } from "fs";
import path from "path";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { getSiteBranding } from "@/lib/branding";
import { EMAIL_LOGO_CID, EMAIL_LOGO_SLOT, emailLogoHtml } from "@/lib/email-layout";
import { prisma } from "@/lib/prisma";
import { decryptSmtpPassword } from "@/lib/smtp-password";
import {
  type SmtpEncryptionMode,
  isSmtpEncryptionMode,
} from "@/lib/smtp-encryption";

export type { SmtpEncryptionMode } from "@/lib/smtp-encryption";

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  /** Mit cid wird ein Bild im Text eingebettet (src="cid:…"). */
  attachments?: { filename: string; content: Buffer; contentType?: string; cid?: string }[];
};

export type ResolvedSmtp = {
  host: string;
  port: number;
  user: string;
  /** null = gespeichert, aber nicht lesbar, weil SESSION_SECRET geändert wurde */
  pass: string | null;
  from: string;
  encryption: SmtpEncryptionMode;
};

function encryptionFromEnv(): SmtpEncryptionMode | null {
  const e = process.env.SMTP_ENCRYPTION?.trim().toUpperCase();
  if (e === "SSL" || e === "SMTPS") return "SSL";
  if (e === "NONE" || e === "PLAIN") return "NONE";
  if (e === "STARTTLS" || e === "TLS") return "STARTTLS";
  if (process.env.SMTP_SECURE === "true" || process.env.SMTP_SECURE === "1") return "SSL";
  return null;
}

function resolveEncryption(
  rowEnc: string | null | undefined,
  port: number,
): SmtpEncryptionMode {
  const raw = rowEnc?.trim().toUpperCase() ?? "";
  if (isSmtpEncryptionMode(raw)) return raw;
  const fromEnv = encryptionFromEnv();
  if (fromEnv) return fromEnv;
  return port === 465 ? "SSL" : "STARTTLS";
}

function createTransportForEncryption(cfg: ResolvedSmtp): Transporter {
  const { host, port, user, pass, encryption } = cfg;
  const auth = { user, pass: pass ?? "" };

  if (encryption === "SSL") {
    return nodemailer.createTransport({ host, port, secure: true, auth });
  }
  if (encryption === "NONE") {
    return nodemailer.createTransport({
      host,
      port,
      secure: false,
      ignoreTLS: true,
      auth,
    });
  }
  // STARTTLS: Aufbau unverschlüsselt, Upgrade per STARTTLS (typisch Port 587)
  return nodemailer.createTransport({
    host,
    port,
    secure: false,
    requireTLS: false,
    auth,
  });
}

/**
 * SMTP aus AppSettings (Admin) mit Fallback auf Umgebungsvariablen (.env).
 */
export async function resolveSmtpConfig(): Promise<ResolvedSmtp | null> {
  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const host = (row?.smtpHost?.trim() || process.env.SMTP_HOST?.trim() || "") || "";
  const portFromEnv = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : null;
  const portNum = row?.smtpPort ?? portFromEnv;
  const port = portNum != null && !Number.isNaN(portNum) ? portNum : 587;
  const user = (row?.smtpUser?.trim() || process.env.SMTP_USER?.trim() || "") || "";
  const pass =
    row?.smtpPass != null && row.smtpPass !== ""
      ? decryptSmtpPassword(row.smtpPass)
      : (process.env.SMTP_PASS ?? "");
  const from =
    (row?.smtpFrom?.trim() || process.env.SMTP_FROM?.trim() || "") || "EventDispo <noreply@localhost>";
  const encryption = resolveEncryption(row?.smtpEncryption ?? null, port);

  if (!host || !user) {
    return null;
  }
  return { host, port, user, pass, from, encryption };
}

/**
 * Pfad des Vereinslogos für die Einbettung in E-Mails. Nur lokale PNG/JPEG aus public/,
 * weil SVG und WebP in vielen Mailprogrammen nicht angezeigt werden.
 */
async function embeddableLogoFile(): Promise<string | null> {
  const { menuLogoPath } = await getSiteBranding();
  if (!menuLogoPath || !/^\/.+\.(png|jpe?g)$/i.test(menuLogoPath)) return null;
  const publicDir = path.join(process.cwd(), "public");
  const file = path.join(publicDir, menuLogoPath);
  return file.startsWith(publicDir + path.sep) && existsSync(file) ? file : null;
}

/**
 * Versand über SMTP (Admin-Einstellungen oder .env).
 * Ohne SMTP-Konfiguration wird nur protokolliert (Entwicklung).
 * Bei SMTP-Fehlern wird eine Error mit verständlichem Text geworfen (Server-Logs enthalten Details).
 */
export async function sendMail(input: SendMailInput): Promise<{ ok: boolean; skipped?: boolean }> {
  const cfg = await resolveSmtpConfig();
  if (!cfg) {
    console.info("[mail] SMTP nicht konfiguriert, E-Mail nicht gesendet:", input.to, input.subject);
    return { ok: true, skipped: true };
  }

  if (cfg.pass === null) {
    console.error("[mail] Gespeichertes SMTP-Passwort ist nicht lesbar (SESSION_SECRET geändert?).");
    throw new Error(
      "Das gespeicherte SMTP-Passwort ist nicht mehr lesbar, weil SESSION_SECRET geändert wurde. Bitte gib es in den SMTP-Einstellungen neu ein.",
    );
  }

  const transporter = createTransportForEncryption(cfg);

  const logoFile = input.html.includes(EMAIL_LOGO_SLOT) ? await embeddableLogoFile() : null;
  const html = input.html.replace(EMAIL_LOGO_SLOT, logoFile ? emailLogoHtml() : "");
  const attachments = [
    ...(logoFile
      ? [{ path: logoFile, cid: EMAIL_LOGO_CID, contentDisposition: "inline" as const }]
      : []),
    ...(input.attachments ?? []).map((a) => (a.cid ? { ...a, contentDisposition: "inline" as const } : a)),
  ];

  try {
    await transporter.sendMail({
      from: cfg.from,
      to: input.to,
      subject: input.subject,
      html,
      attachments,
    });
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[mail] sendMail fehlgeschlagen:", msg);
    throw new Error(
      `SMTP-Versand fehlgeschlagen (${msg}). Prüfe Host, Port, Verschlüsselung und Absender-Adresse in den SMTP-Einstellungen.`,
    );
  }
}
