import { randomBytes } from "crypto";
import { AssignmentStatus, CompetingInviteStatus } from "@prisma/client";
import { addDays } from "date-fns";
import { appBaseUrl } from "@/lib/app-url";
import {
  emailAnswerButtons,
  emailFallbackLink,
  emailHelpRequest,
  emailNote,
  emailShiftCard,
  emailShiftList,
  emailThanks,
  layoutEmail,
} from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";

const newToken = () => randomBytes(24).toString("hex");

/** Noch nicht angefragte Schichten einer Person in der Veranstaltung, mit slotIds nur die genannten. */
export async function findUnsentShifts(eventId: string, volunteerId: string, slotIds?: string[]) {
  const slots = await prisma.shiftSlot.findMany({
    where: {
      ...(slotIds && { id: { in: slotIds } }),
      assignment: { volunteerId, status: AssignmentStatus.DRAFT, inviteSentAt: null },
      shift: { task: { area: { eventDay: { eventId } } } },
    },
    include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
  });
  return slots.sort(compareSlotsByTime);
}

/**
 * Fragt die Person per E-Mail für diese Schichten an. Wirft einen Fehler, wenn der Versand scheitert
 * oder dieselbe Anfrage gerade schon verschickt wird.
 */
export async function sendShiftRequest(
  volunteer: { id: string; fullName: string; email: string },
  eventName: string,
  slots: Awaited<ReturnType<typeof findUnsentShifts>>,
): Promise<{ ok: boolean; skipped?: boolean }> {
  const expiresAt = addDays(new Date(), 14);
  const batchToken = newToken();
  const inviteSentAt = new Date();
  const own = {
    shiftSlotId: { in: slots.map((s) => s.id) },
    volunteerId: volunteer.id,
    status: AssignmentStatus.DRAFT,
  };
  await prisma.$transaction(async (tx) => {
    // Schon vor dem Versand als angefragt markieren: Bei zwei gleichzeitigen Klicks geht nur eine Mail raus.
    const { count } = await tx.assignment.updateMany({ where: { ...own, inviteSentAt: null }, data: { inviteSentAt } });
    if (count !== slots.length) throw new Error("Die Anfrage wurde gerade schon verschickt, oder der Plan hat sich geändert.");
    for (const { id: shiftSlotId } of slots) {
      const data = { token: newToken(), batchToken, expiresAt, status: CompetingInviteStatus.PENDING };
      await tx.slotCompetingInvite.upsert({
        where: { shiftSlotId_volunteerId: { shiftSlotId, volunteerId: volunteer.id } },
        create: { shiftSlotId, volunteerId: volunteer.id, ...data },
        update: data,
      });
    }
  });

  const url = `${appBaseUrl()}/a/anfrage/${batchToken}`;
  const many = slots.length > 1;
  const question = many
    ? "Könntest du dir vorstellen, bei folgenden Schichten zu helfen?"
    : "Könntest du dir vorstellen, bei folgender Schicht zu helfen?";
  const inner = `
    ${emailHelpRequest(volunteer.fullName, eventName, question)}
    ${many ? emailShiftList(slots.map(slotDetails)) : emailShiftCard(slotDetails(slots[0]))}
    ${many ? "<p>Du kannst jede Schicht einzeln zu- oder absagen.</p>" : ""}
    ${emailAnswerButtons(many ? "Jetzt antworten" : "Ja, ich helfe", url)}
    ${emailThanks()}
    ${emailNote(`Der Link ist gültig bis ${expiresAt.toLocaleDateString("de-DE")}.`)}
    ${emailNote(emailFallbackLink(url))}
  `;
  try {
    return await sendMail({
      to: volunteer.email,
      subject: `${eventName}: Kannst du uns helfen?`,
      html: layoutEmail(inner, "Wir brauchen deine Hilfe"),
    });
  } catch (e) {
    await prisma.assignment.updateMany({ where: { ...own, inviteSentAt }, data: { inviteSentAt: null } });
    throw e;
  }
}
