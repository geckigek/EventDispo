import { NextResponse } from "next/server";
import { addDays } from "date-fns";
import { z } from "zod";
import { EventLifecycleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { appBaseUrl } from "@/lib/app-url";
import { compareSlotsByTime, loadSlotWithEvent, slotDetails, slotIsBlocked } from "@/lib/slot-context";
import { emailAnswerButtons, emailFallbackLink, emailHelpRequest, emailNote, emailShiftList, emailThanks, layoutEmail } from "@/lib/email-layout";
import { sendMail } from "@/lib/mail";
import { checkStationAge } from "@/lib/station-age";

const bodySchema = z.object({
  volunteerId: z.string().min(1),
  shiftSlotIds: z.array(z.string().min(1)).min(2).max(20),
  expiresInDays: z.number().int().min(1).max(60).optional(),
  ageConfirmed: z.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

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
    return NextResponse.json({ error: "Mindestens zwei Schicht-Optionen nötig." }, { status: 400 });
  }

  const vol = await prisma.volunteer.findUnique({ where: { id: parsed.data.volunteerId } });
  if (!vol) {
    return NextResponse.json({ error: "Person nicht im Helfer-Pool" }, { status: 400 });
  }

  const uniqueSlots = Array.from(new Set(parsed.data.shiftSlotIds));
  const slots: NonNullable<Awaited<ReturnType<typeof loadSlotWithEvent>>>[] = [];
  for (const sid of uniqueSlots) {
    const slot = await loadSlotWithEvent(sid);
    if (!slot) {
      return NextResponse.json({ error: "Ungültiger Schichtplatz" }, { status: 400 });
    }
    const eid = slot.shift.task.area.eventDay.eventId;
    if (eid !== params.id) {
      return NextResponse.json({ error: "Schichtplatz gehört nicht zu diesem Event" }, { status: 400 });
    }
    if (slot.isClosed || slotIsBlocked(slot.assignment)) {
      return NextResponse.json({ error: `Platz belegt oder geschlossen: ${sid}` }, { status: 400 });
    }
    slots.push(slot);
  }

  slots.sort(compareSlotsByTime);

  const ageError = await checkStationAge([vol], slots.map((s) => s.shift.task.name), parsed.data.ageConfirmed);
  if (ageError) return ageError;

  const expiresAt = addDays(new Date(), parsed.data.expiresInDays ?? 14);

  const bundle = await prisma.offerBundle.create({
    data: {
      volunteerId: parsed.data.volunteerId,
      eventId: params.id,
      expiresAt,
      options: {
        create: uniqueSlots.map((shiftSlotId) => ({ shiftSlotId })),
      },
    },
    include: {
      volunteer: true,
      event: true,
    },
  });

  const url = `${appBaseUrl()}/a/vorschlag/${bundle.token}`;
  const inner = `
    ${emailHelpRequest(bundle.volunteer.fullName, bundle.event.name, "Könntest du dir vorstellen, bei einer der folgenden Schichten zu helfen?")}
    ${emailShiftList(slots.map(slotDetails))}
    ${emailAnswerButtons("Schicht auswählen", url)}
    ${emailThanks()}
    ${emailNote(`Der Link ist gültig bis ${expiresAt.toLocaleDateString("de-DE")}.`)}
    ${emailNote(emailFallbackLink(url))}
  `;
  await sendMail({
    to: bundle.volunteer.email,
    subject: `${bundle.event.name}: Kannst du uns helfen?`,
    html: layoutEmail(inner, "Wir brauchen deine Hilfe"),
  });

  return NextResponse.json({ ok: true, token: bundle.token, expiresAt });
}
