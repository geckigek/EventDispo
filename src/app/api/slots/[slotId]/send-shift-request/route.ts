import { randomBytes } from "crypto";
import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { AssignmentStatus, CompetingInviteStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { appBaseUrl } from "@/lib/app-url";
import { emailAnswerButtons, emailFallbackLink, emailHelpRequest, emailNote, emailShiftCard, emailShiftList, emailThanks, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";
import { checkStationAge } from "@/lib/station-age";

function newToken(): string {
  return randomBytes(24).toString("hex");
}

type Params = { params: Promise<{ slotId: string }> };

export async function POST(_req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const slot = await prisma.shiftSlot.findUnique({
    where: { id: params.slotId },
    include: {
      assignment: { include: { volunteer: true } },
      shift: {
        include: {
          task: {
            include: {
              area: { include: { eventDay: { include: { event: true } } } },
            },
          },
        },
      },
    },
  });

  if (!slot) {
    return NextResponse.json({ error: "Slot nicht gefunden" }, { status: 404 });
  }

  const eventId = slot.shift.task.area.eventDay.eventId;
  const writable = await getWritableEvent(session.user, eventId);
  if (!writable) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const a = slot.assignment;
  if (!a?.volunteerId || !a.volunteer) {
    return NextResponse.json({ error: "Keine Person zugewiesen." }, { status: 400 });
  }
  if (a.status !== AssignmentStatus.DRAFT) {
    return NextResponse.json({ error: "Nur bei Entwurfs-Zuweisung möglich." }, { status: 400 });
  }
  if (a.inviteSentAt) {
    return NextResponse.json({ error: "Anfrage wurde bereits per E-Mail gesendet." }, { status: 400 });
  }

  const volunteer = a.volunteer;
  const eventName = slot.shift.task.area.eventDay.event.name;

  // Alle noch nicht angefragten Schichten der Person in dieser Veranstaltung kommen in dieselbe Mail.
  const slots = await prisma.shiftSlot.findMany({
    where: {
      assignment: { volunteerId: volunteer.id, status: AssignmentStatus.DRAFT, inviteSentAt: null },
      shift: { task: { area: { eventDay: { eventId } } } },
    },
    include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
  });
  slots.sort(compareSlotsByTime);

  // Ein unbekanntes Alter wurde schon beim Einteilen bestätigt.
  const ageError = await checkStationAge([volunteer], slots.map((s) => s.shift.task.name), true);
  if (ageError) return ageError;

  const expiresAt = addDays(new Date(), 14);
  const batchToken = newToken();
  await prisma.$transaction(
    slots.map(({ id: shiftSlotId }) => {
      const data = { token: newToken(), batchToken, expiresAt, status: CompetingInviteStatus.PENDING };
      return prisma.slotCompetingInvite.upsert({
        where: { shiftSlotId_volunteerId: { shiftSlotId, volunteerId: volunteer.id } },
        create: { shiftSlotId, volunteerId: volunteer.id, ...data },
        update: data,
      });
    }),
  );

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

  let mailResult: { ok: boolean; skipped?: boolean };
  try {
    mailResult = await sendMail({
      to: volunteer.email,
      subject: `${eventName}: Kannst du uns helfen?`,
      html: layoutEmail(inner, "Wir brauchen deine Hilfe"),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "E-Mail konnte nicht gesendet werden.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  await prisma.assignment.updateMany({
    where: {
      shiftSlotId: { in: slots.map((s) => s.id) },
      volunteerId: volunteer.id,
      status: AssignmentStatus.DRAFT,
    },
    data: { inviteSentAt: new Date() },
  });

  return NextResponse.json({ ok: true, requested: slots.length, emailSkipped: mailResult.skipped === true });
}
