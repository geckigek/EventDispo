import { createHash, randomBytes } from "crypto";
import { logActivity } from "@/lib/activity-log";
import { appBaseUrl } from "@/lib/app-url";
import { emailButton, emailFallbackLink, emailNote, escapeHtml, layoutEmail } from "@/lib/email-layout";
import { clearLoginAttempts } from "@/lib/login-limit";
import { sendMail } from "@/lib/mail";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const VALID_MS = 60 * 60 * 1000;

/** Gespeichert wird nur der Hash, damit eine Datensicherung keine verwendbaren Links enthält. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Verschickt den Link, falls es ein Konto gibt. Ein älterer Link wird dabei ungültig. */
export async function sendPasswordResetMail(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
  if (!user) return;

  const token = randomBytes(32).toString("base64url");
  const data = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VALID_MS) };
  await prisma.passwordResetToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });

  const url = `${appBaseUrl()}/passwort-neu/${token}`;
  const inner = `
    <p>Hallo ${escapeHtml(user.name)},</p>
    <p>für dein Konto wurde ein neues Passwort angefordert. Über diesen Link kannst du es festlegen:</p>
    ${emailButton("Neues Passwort festlegen", url)}
    <p>Der Link gilt eine Stunde und nur einmal.</p>
    <p>Du hast das nicht angefordert? Dann brauchst du nichts zu tun, dein bisheriges Passwort bleibt gültig.</p>
    ${emailNote(emailFallbackLink(url))}
  `;
  await sendMail({
    to: user.email,
    subject: "Neues Passwort für EventDispo",
    html: layoutEmail(inner, "Neues Passwort"),
  });
}

export async function isPasswordResetTokenValid(token: string): Promise<boolean> {
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  return !!row && row.expiresAt > new Date();
}

/** Löst den Link ein und beendet alle bestehenden Anmeldungen. Gibt false zurück, wenn er nicht (mehr) gilt. */
export async function resetPasswordWithToken(token: string, password: string): Promise<boolean> {
  const tokenHash = hashToken(token);
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!row || row.expiresAt <= new Date()) return false;

  const passwordHash = await hashPassword(password);
  const email = await prisma.$transaction(async (tx) => {
    // Erst löschen: Bei gleichzeitigen Anfragen gewinnt nur eine.
    const { count } = await tx.passwordResetToken.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (count === 0) return null;
    const user = await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
      select: { email: true },
    });
    return user.email;
  });
  if (email === null) return false;
  clearLoginAttempts(email);
  await logActivity({ action: "auth.password_reset", actor: { userId: row.userId, via: "link" } });
  return true;
}
