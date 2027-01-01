/** Wird von Next.js einmal beim Start des Servers aufgerufen. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { encryptStoredSmtpPassword } = await import("@/lib/smtp-password");
  await encryptStoredSmtpPassword().catch((e) => {
    console.error("SMTP-Passwort konnte nicht verschlüsselt werden:", e instanceof Error ? e.message : e);
  });
}
