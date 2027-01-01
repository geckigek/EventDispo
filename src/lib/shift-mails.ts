import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/app-url";
import { emailButton, emailFallbackLink, emailNote, emailShiftList, escapeHtml, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import type { SlotDetails } from "@/lib/slot-context";

function schedule(eventId: string, label: string): string {
  const url = `${appBaseUrl()}/events/${eventId}/schichtplan`;
  return `${emailButton(label, url)}${emailNote(emailFallbackLink(url))}`;
}

/**
 * Diese Mails begleiten eine bereits gespeicherte Aktion. Ein Versandfehler darf sie nicht scheitern lassen
 * und wird deshalb nur protokolliert und als false gemeldet.
 */
async function trySend(mail: Parameters<typeof sendMail>[0]): Promise<boolean> {
  try {
    await sendMail(mail);
    return true;
  } catch {
    return false;
  }
}

/** Mail an die Person, die die Veranstaltung angelegt hat. */
async function mailPlanner(
  eventId: string,
  build: (eventName: string) => { subject: string; title: string; text: string; button: string },
  content: string,
): Promise<boolean> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { name: true, createdBy: { select: { name: true, email: true } } },
  });
  if (!event) return false;
  const { subject, title, text, button } = build(event.name);
  const inner = `
    <p>Hallo ${escapeHtml(event.createdBy.name)},</p>
    <p>${text}</p>
    ${content}
    ${schedule(eventId, button)}
  `;
  return trySend({ to: event.createdBy.email, subject, html: layoutEmail(inner, title) });
}

export function mailPlannerRequested(eventId: string, volunteerName: string, shifts: SlotDetails[]) {
  const many = shifts.length > 1;
  return mailPlanner(
    eventId,
    (eventName) => ({
      subject: `${eventName}: ${volunteerName} möchte helfen`,
      title: many ? "Neue Schichtanfragen" : "Neue Schichtanfrage",
      text: `<strong>${escapeHtml(volunteerName)}</strong> möchte bei <strong>${escapeHtml(eventName)}</strong> ${
        many ? "folgende Schichten" : "folgende Schicht"
      } übernehmen. Bitte sag zu oder lehne ab:`,
      button: many ? "Anfragen ansehen" : "Anfrage ansehen",
    }),
    emailShiftList(shifts),
  );
}

/** Nach einer Absage hat die Person angegeben, wann sie stattdessen helfen könnte. */
export function mailPlannerAvailable(eventId: string, volunteerName: string, times: string[], note: string | null) {
  return mailPlanner(
    eventId,
    (eventName) => ({
      subject: `${eventName}: ${volunteerName} kann zu anderen Zeiten`,
      title: "Andere Zeiten möglich",
      text: `<strong>${escapeHtml(volunteerName)}</strong> hat abgesagt, könnte bei <strong>${escapeHtml(eventName)}</strong> aber zu diesen Zeiten helfen:`,
      button: "Schichtplan öffnen",
    }),
    `<ul>${times.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
    ${note ? `<p>Bemerkung: ${escapeHtml(note).replace(/\r?\n/g, "<br/>")}</p>` : ""}`,
  );
}

export function mailPlannerDeclined(eventId: string, volunteerName: string, shifts: SlotDetails[]) {
  const many = shifts.length > 1;
  return mailPlanner(
    eventId,
    (eventName) => ({
      subject: `${eventName}: Absage von ${volunteerName}`,
      title: many ? "Schichten abgesagt" : "Schicht abgesagt",
      text: `<strong>${escapeHtml(volunteerName)}</strong> kann bei <strong>${escapeHtml(eventName)}</strong> ${
        many ? "folgende Schichten nicht übernehmen" : "folgende Schicht nicht übernehmen"
      }:`,
      button: "Schichtplan öffnen",
    }),
    emailShiftList(shifts),
  );
}

/** Die Planung lehnt eine Selbstanmeldung ab. Zusagen bestätigt sendShiftConfirmation(). */
export function mailHelperRejected(
  volunteer: { fullName: string; email: string },
  event: { id: string; name: string },
  shifts: SlotDetails[],
) {
  return trySend({
    to: volunteer.email,
    subject: `${event.name}: Deine Schichtanfrage`,
    html: layoutEmail(
      `<p>Hallo ${escapeHtml(volunteer.fullName)},</p>
      <p>danke, dass du bei <strong>${escapeHtml(event.name)}</strong> helfen möchtest! ${
        shifts.length > 1 ? "Folgende Schichten können" : "Folgende Schicht können"
      } wir dir leider nicht zuteilen:</p>
      ${emailShiftList(shifts)}
      <p>Vielleicht passt eine andere freie Schicht? Wir freuen uns über deine Hilfe!</p>
      ${schedule(event.id, "Freie Schichten ansehen")}`,
      "Leider nicht möglich",
    ),
  });
}

/** Die Planung hat Schichten gestrichen, für die die Person schon angefragt oder eingeteilt war. */
export function mailHelperShiftsDropped(
  volunteer: { fullName: string; email: string },
  event: { id: string; name: string },
  shifts: SlotDetails[],
) {
  const many = shifts.length > 1;
  return trySend({
    to: volunteer.email,
    subject: `${event.name}: ${many ? "Schichten entfallen" : "Schicht entfällt"}`,
    html: layoutEmail(
      `<p>Hallo ${escapeHtml(volunteer.fullName)},</p>
      <p>der Schichtplan von <strong>${escapeHtml(event.name)}</strong> wurde geändert. Dein Platz ${
        many ? "in folgenden Schichten" : "in folgender Schicht"
      } entfällt:</p>
      ${emailShiftList(shifts)}
      <p>Du musst nichts weiter tun. Danke, dass du helfen wolltest!</p>`,
      many ? "Schichten entfallen" : "Schicht entfällt",
    ),
  });
}
