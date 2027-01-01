export const SMTP_ENCRYPTION_MODES = ["STARTTLS", "SSL", "NONE"] as const;
export type SmtpEncryptionMode = (typeof SMTP_ENCRYPTION_MODES)[number];

export const SMTP_ENCRYPTION_LABELS: Record<SmtpEncryptionMode, string> = {
  STARTTLS: "STARTTLS (TLS, z. B. Port 587)",
  SSL: "SSL/TLS (SMTPS, z. B. Port 465)",
  NONE: "Keine Verschlüsselung (nur vertrauenswürdige Netze)",
};

export function isSmtpEncryptionMode(v: string | null | undefined): v is SmtpEncryptionMode {
  return v != null && (SMTP_ENCRYPTION_MODES as readonly string[]).includes(v);
}
