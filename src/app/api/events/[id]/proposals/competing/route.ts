import { NextResponse } from "next/server";
import { addDays } from "date-fns";
import { randomBytes } from "crypto";
import { z } from "zod";
import { CompetingInviteStatus, EventLifecycleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { appBaseUrl } from "@/lib/app-url";
import { loadSlotWithEvent, slotDetails, slotIsBlocked } from "@/lib/slot-context";
import { emailAnswerButtons, emailFallbackLink, emailHelpRequest, emailNote, emailShiftCard, emailThanks, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import { checkStationAge } from "@/lib/station-age";

const bodySchema = z.object({
  shiftSlotId: z.string().min(1),
  volunteerIds: z.array(z.string().min(1)).min(2).max(30),
  expiresInDays: z.number().int().min(1).max(30).optional(),
  ageConfirmed: z.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

function newToken(): string {
  return randomBytes(24).toString("hex");
}

export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const writable = await getWritableEvent(session.user, params.id);
  if (!writable) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  if (writable.lifecycleStatus !== EventLifecycleStatus.REGISTRATION_OPEN) {
    return NextResponse.json(
      { error: "E-Mail-Vorschläge zur Anmeldung nur bei Status „Anmeldung offen“." },
      { status: 400 },
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Mindestens zwei Personen nötig." }, { status: 400 });
  }

  const slot = await loadSlotWithEvent(parsed.data.shiftSlotId);
  if (!slot) {
    return NextResponse.json({ error: "Schichtplatz nicht gefunden" }, { status: 404 });
  }
  const eid = slot.shift.task.area.eventDay.eventId;
  if (eid !== params.id) {
    return NextResponse.json({ error: "Schichtplatz gehört nicht zu diesem Event" }, { status: 400 });
  }
  if (slot.isClosed || slotIsBlocked(slot.assignment)) {
    return NextResponse.json({ error: "Platz ist bereits belegt oder geschlossen" }, { status: 400 });
  }

  const uniqueVols = Array.from(new Set(parsed.data.volunteerIds));
  const volunteers = await prisma.volunteer.findMany({ where: { id: { in: uniqueVols } } });
  if (volunteers.length !== uniqueVols.length) {
    return NextResponse.json({ error: "Person nicht im Helfer-Pool" }, { status: 400 });
  }
  const ageError = await checkStationAge(volunteers, [slot.shift.task.name], parsed.data.ageConfirmed);
  if (ageError) return ageError;

  const expiresAt = addDays(new Date(), parsed.data.expiresInDays ?? 7);
  const eventName = writable.name;
  const invites: { token: string; email: string; name: string }[] = [];

  for (const volunteerId of uniqueVols) {
    const token = newToken();
    await prisma.slotCompetingInvite.upsert({
      where: {
        shiftSlotId_volunteerId: {
          shiftSlotId: parsed.data.shiftSlotId,
          volunteerId,
        },
      },
      create: {
        shiftSlotId: parsed.data.shiftSlotId,
        volunteerId,
        token,
        expiresAt,
        status: CompetingInviteStatus.PENDING,
      },
      update: {
        token,
        batchToken: null,
        expiresAt,
        status: CompetingInviteStatus.PENDING,
      },
    });
    const vol = await prisma.volunteer.findUnique({ where: { id: volunteerId } });
    if (vol) invites.push({ token, email: vol.email, name: vol.fullName });
  }

  for (const inv of invites) {
    const url = `${appBaseUrl()}/a/einladung/${inv.token}`;
    const inner = `
      ${emailHelpRequest(inv.name, eventName, "Könntest du dir vorstellen, bei folgender Schicht zu helfen?")}
      ${emailShiftCard(slotDetails(slot))}
      <p>Wir haben mehrere Personen gefragt. <strong>Wer zuerst zusagt, bekommt den Platz.</strong></p>
      ${emailAnswerButtons("Ja, ich helfe", url)}
      ${emailThanks()}
      ${emailNote(`Der Link ist gültig bis ${expiresAt.toLocaleDateString("de-DE")}.`)}
      ${emailNote(emailFallbackLink(url))}
    `;
    await sendMail({
      to: inv.email,
      subject: `${eventName}: Kannst du uns helfen?`,
      html: layoutEmail(inner, "Wir brauchen deine Hilfe"),
    });
  }

  return NextResponse.json({ ok: true, sent: invites.length });
}
