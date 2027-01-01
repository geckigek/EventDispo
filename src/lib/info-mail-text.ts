import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);

export const infoMailSchema = z.object({
  organization: text(200),
  subject: text(200).min(1),
  intro: text(5000),
  info: text(10000),
  closing: text(5000),
  footer: text(2000),
});
/** Texte der Infomail, wie sie die Planung eingibt */
export type InfoMailText = z.infer<typeof infoMailSchema>;

/** Höchstgröße aller eigenen Anhänge zusammen; viele Postfächer lehnen größere Mails ab. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function defaultInfoMail(
  event: { name: string; description: string | null },
  previous: InfoMailText | null,
): InfoMailText {
  return {
    organization: previous?.organization ?? "",
    subject: `${event.name}: Infos und deine Schichten`,
    intro: `vielen Dank, dass du dich bereit erklärt hast, eine oder mehrere Schichten bei „${event.name}“ zu übernehmen!`,
    info: event.description?.trim() ?? "",
    closing:
      previous?.closing ??
      "Solltest du noch Fragen haben, melde dich gerne bei uns.\n\nWir freuen uns auf ein tolles Fest mit dir. Nochmals vielen Dank für deine Unterstützung!\n\nViele Grüße",
    footer: previous?.footer ?? "",
  };
}
