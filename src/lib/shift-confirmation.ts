import { randomBytes } from "crypto";
import { AssignmentStatus, EventLifecycleStatus, type Prisma } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { appBaseUrl } from "@/lib/app-url";
import {
  emailButton,
  emailFallbackLink,
  emailNote,
  emailSecondaryButton,
  emailShiftCard,
  escapeHtml,
  layoutEmail,
} from "@/lib/email-layout";
import { releaseOwnSlot } from "@/lib/invite-answer";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { handleDecline } from "@/lib/replacement";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";

const assignmentInclude = {
  volunteer: true,
  shiftSlot: {
    include: {
      shift: {
        include: { task: { include: { area: { include: { eventDay: { include: { event: true } } } } } } },
      },
    },
  },
} satisfies Prisma.AssignmentInclude;

/** Event-Tage sind reine Datumswerte (Mitternacht UTC). */
export function isPastDay(date: Date): boolean {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
  return date.toISOString().slice(0, 10) < today;
}

/**
 * Bestätigungsmail nach fester Zusage, mit persönlichem Absage-Link je Schicht.
 * Alle Plätze müssen zur selben Person und Veranstaltung gehören. Die Zusage ist bereits gespeichert;
 * Fehler werden daher nur protokolliert und als false gemeldet.
 */
export async function sendShiftConfirmation(shiftSlotIds: string[]): Promise<boolean> {
  if (shiftSlotIds.length === 0) return true;
  try {
    const assignments = await prisma.assignment.findMany({
      where: { shiftSlotId: { in: shiftSlotIds }, status: AssignmentStatus.CONFIRMED, volunteerId: { not: null } },
      include: assignmentInclude,
    });
    const volunteer = assignments[0]?.volunteer;
    if (!volunteer) return false;
    assignments.sort((a, b) => compareSlotsByTime(a.shiftSlot, b.shiftSlot));

    const cards: string[] = [];
    for (const a of assignments) {
      const token = randomBytes(24).toString("hex");
      await prisma.assignmentCancelLink.upsert({
        where: { assignmentId: a.id },
        create: { assignmentId: a.id, volunteerId: volunteer.id, token },
        update: { volunteerId: volunteer.id, token, cancelledAt: null, createdAt: new Date() },
      });
      const url = `${appBaseUrl()}/a/absage/${token}`;
      cards.push(
        `${emailShiftCard(slotDetails(a.shiftSlot), a.shiftSlot.shift.task.subtitle?.trim())}
        ${emailSecondaryButton("Diese Schicht absagen", url)}${emailNote(emailFallbackLink(url))}`,
      );
    }

    const event = assignments[0].shiftSlot.shift.task.area.eventDay.event;
    // Ohne Konto ist nur der veröffentlichte Plan erreichbar.
    let planUrl: string | null = null;
    if (event.schedulePublishedAt && event.scheduleShareToken) {
      planUrl = `${appBaseUrl()}/p/schichtplan/${encodeURIComponent(event.scheduleShareToken)}`;
    } else if (volunteer.userId) {
      planUrl = `${appBaseUrl()}/events/${event.id}/schichtplan`;
    }
    const description = event.description?.trim();

    const inner = `
    <p>Hallo ${escapeHtml(volunteer.fullName)},</p>
    <p>schön, dass du bei <strong>${escapeHtml(event.name)}</strong> dabei bist! Du bist für ${
      assignments.length > 1 ? "folgende Schichten" : "folgende Schicht"
    } fest eingeteilt:</p>
    ${cards.join("")}
    ${description ? `<p style="margin-top:24px;">${escapeHtml(description).replace(/\r?\n/g, "<br/>")}</p>` : ""}
    ${planUrl ? emailButton("Schichtplan ansehen", planUrl) : ""}
    <p style="margin-top:24px;">Falls dir doch etwas dazwischenkommt, sag bitte so früh wie möglich ab, damit wir Ersatz finden. Vielen Dank für deine Unterstützung!</p>
    ${emailNote("Die Absage-Links sind persönlich, bitte leite diese E-Mail nicht weiter.")}
  `;
    await sendMail({
      to: volunteer.email,
      subject: `${event.name}: Deine Zusage`,
      html: layoutEmail(inner, "Du bist dabei!"),
    });
    return true;
  } catch (e) {
    console.error("[shift-confirmation] Bestätigungsmail fehlgeschlagen:", e);
    return false;
  }
}

export type CancelState = "active" | "cancelled" | "changed" | "past";

/** Status eines Absage-Links; null bei unbekanntem Token. */
export async function loadCancelLink(token: string) {
  const link = await prisma.assignmentCancelLink.findUnique({
    where: { token },
    include: { volunteer: true, assignment: { include: assignmentInclude } },
  });
  if (!link) return null;
  const { assignment: a } = link;
  const { task } = a.shiftSlot.shift;
  const { date, event } = task.area.eventDay;

  let state: CancelState = "active";
  if (link.cancelledAt) state = "cancelled";
  else if (a.volunteerId !== link.volunteerId || a.status !== AssignmentStatus.CONFIRMED) state = "changed";
  else if (isPastDay(date) || event.lifecycleStatus === EventLifecycleStatus.EVENT_COMPLETED) state = "past";

  return {
    link,
    state,
    eventId: event.id,
    eventName: event.name,
    volunteerName: link.volunteer.fullName,
    slot: slotDetails(a.shiftSlot),
    hint: task.subtitle?.trim() || null,
  };
}

/** Sagt die Schicht ab: Platz wird wieder frei, die Planung wird per E-Mail informiert. */
export async function cancelShiftByToken(token: string): Promise<CancelState | null> {
  const loaded = await loadCancelLink(token);
  if (!loaded) return null;
  if (loaded.state !== "active") return loaded.state;
  const { link } = loaded;

  const cancelled = await prisma.$transaction(async (tx) => {
    const freed = await releaseOwnSlot(tx, {
      id: link.assignmentId,
      shiftSlotId: link.assignment.shiftSlotId,
      volunteerId: link.volunteerId,
      status: AssignmentStatus.CONFIRMED,
    });
    if (freed) await tx.assignmentCancelLink.update({ where: { id: link.id }, data: { cancelledAt: new Date() } });
    return freed;
  });
  // Doppelklick oder gleichzeitige Umplanung: aktuellen Stand melden.
  if (!cancelled) return (await loadCancelLink(token))?.state ?? null;

  const person = { id: link.volunteerId, fullName: loaded.volunteerName };
  await logActivity({
    action: "shift.declined",
    actor: { volunteer: person },
    eventId: loaded.eventId,
    person,
    slots: [link.assignment.shiftSlot],
  });
  handleDecline(loaded.eventId, loaded.volunteerName, [link.assignment.shiftSlot]);
  return "cancelled";
}
