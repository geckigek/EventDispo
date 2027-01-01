import type { Metadata } from "next";
import { isPasswordResetTokenValid } from "@/lib/password-reset";
import { NewPasswordForm } from "./NewPasswordForm";

// Der Link ist geheim und darf nicht an andere Seiten weitergegeben werden.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function NewPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <NewPasswordForm token={token} initiallyValid={await isPasswordResetTokenValid(token)} />;
}
