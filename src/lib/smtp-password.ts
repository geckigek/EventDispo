import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { sessionSecret } from "@/lib/session";

/**
 * Das SMTP-Passwort wird mit AES-256-GCM verschlüsselt gespeichert. Der Schlüssel leitet sich aus
 * SESSION_SECRET ab und steht damit nicht in der Datenbank.
 */
const PREFIX = "enc:v1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function encryptionKey(): Buffer {
  return Buffer.from(hkdfSync("sha256", sessionSecret(), "", "eventdispo smtp-passwort", 32));
}

export function encryptSmtpPassword(plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

/** Gibt null zurück, wenn das Passwort mit einem anderen SESSION_SECRET verschlüsselt wurde. */
export function decryptSmtpPassword(stored: string): string | null {
  // Noch nicht umgewandelter Klartext aus Versionen vor 0.5.0
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), "base64");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), raw.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Wandelt ein Klartext-Passwort aus früheren Versionen um. Läuft bei jedem Start. */
export async function encryptStoredSmtpPassword() {
  const row = await prisma.appSettings.findUnique({ where: { id: "default" }, select: { smtpPass: true } });
  if (!row?.smtpPass || row.smtpPass.startsWith(PREFIX)) return;
  // Nur ersetzen, wenn es sich inzwischen nicht geändert hat
  await prisma.appSettings.updateMany({
    where: { id: "default", smtpPass: row.smtpPass },
    data: { smtpPass: encryptSmtpPassword(row.smtpPass) },
  });
  console.log("SMTP-Passwort verschlüsselt.");
}
