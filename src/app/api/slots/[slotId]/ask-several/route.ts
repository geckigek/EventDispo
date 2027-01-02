import { randomBytes } from "crypto";
import { CompetingInviteStatus } from "@prisma/client";
import { addDays } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { appBaseUrl } from "@/lib/app-url";
import {
  emailAnswerButtons,
  emailFallbackLink,
  emailHelpRequest,
  emailNote,
  emailShiftCard,
  emailThanks,
  layoutEmail,
} from "@/lib/email-layout";
import { getWritableEvent } from "@/lib/event-access";
import { openGroupInvites } from "@/lib/group-invites";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { isPastDay } from "@/lib/shift-confirmation";
import { loadSlotWithEvent, slotDetails, slotIsBlocked } from "@/lib/slot-context";
import { checkStationAge } from "@/lib/station-age";
import { volunteerHasTimeOverlapOnEventDay } from "@/lib/volunteer-shift-overlap";

const VALID_DAYS = 7;

const bodySchema = z.object({
  volunteerIds: z.array(z.string().min(1)).min(1).max(30),
  ageConfirmed: z.boolean().optional(),
});

type Params = { params: Promise<{ slotId: string }> };

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Fragt mehrere Personen für denselben freien Platz an. Die erste Zusage bekommt ihn. */
export async function POST(req: Request, props: Params) {
  const { slotId } = await props.params;
  const { user } = await getAppSession();
  if (!user) return fail("Nicht angemeldet", 401);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Ungültige Daten", 400);

  const slot = await loadSlotWithEvent(slotId);
  if (!slot) return fail("Schichtplatz nicht gefunden", 404);
  const { task } = slot.shift;
  const { id: eventDayId, eventId, date } = task.area.eventDay;
  const event = await getWritableEvent(user, eventId);
  if (!event) return fail("Keine Berechtigung", 403);
  if (isPastDay(date)) return fail("Dieser Tag ist schon vorbei.", 400);
  if (slot.isClosed || slotIsBlocked(slot.assignment)) return fail("Der Platz ist inzwischen belegt.", 409);

  // Wer schon gefragt ist, behält seinen Link und bekommt keine zweite Mail.
  const asked = await prisma.slotCompetingInvite.findMany({
    where: { shiftSlotId: slotId, ...openGroupInvites() },
    select: { volunteerId: true },
  });
  const askedIds = new Set(asked.map((a) => a.volunteerId));
  const newIds = Array.from(new Set(parsed.data.volunteerIds)).filter((id) => !askedIds.has(id));
  if (newIds.length === 0) return fail("Diese Personen sind schon gefragt.", 409);
  if (newIds.length + askedIds.size < 2) return fail("Bitte wähle mindestens zwei Personen.", 400);

  const volunteers = await prisma.volunteer.findMany({ where: { id: { in: newIds } } });
  if (volunteers.length !== newIds.length) return fail("Person nicht im Helfer-Pool", 400);

  const busy: string[] = [];
  for (const v of volunteers) {
    const { startTime, endTime } = slot.shift;
    if (await volunteerHasTimeOverlapOnEventDay(v.id, eventDayId, slotId, startTime, endTime)) busy.push(v.fullName);
  }
  if (busy.length > 0) return fail(`Zu dieser Zeit schon eingeteilt: ${busy.join(", ")}.`, 409);

  const ageError = await checkStationAge(volunteers, [task.name], parsed.data.ageConfirmed);
  if (ageError) return ageError;

  const expiresAt = addDays(new Date(), VALID_DAYS);
  const failed: string[] = [];
  let skipped = false;
  for (const v of volunteers) {
    const data = {
      token: randomBytes(24).toString("hex"),
      batchToken: null,
      expiresAt,
      status: CompetingInviteStatus.PENDING,
    };
    const invite = await prisma.slotCompetingInvite.upsert({
      where: { shiftSlotId_volunteerId: { shiftSlotId: slotId, volunteerId: v.id } },
      create: { shiftSlotId: slotId, volunteerId: v.id, ...data },
      update: data,
    });

    const url = `${appBaseUrl()}/a/einladung/${data.token}`;
    const inner = `
      ${emailHelpRequest(v.fullName, event.name, "Könntest du dir vorstellen, bei folgender Schicht zu helfen?")}
      ${emailShiftCard(slotDetails(slot))}
      <p>Wir haben mehrere Personen gefragt. <strong>Wer zuerst zusagt, bekommt den Platz.</strong></p>
      ${emailAnswerButtons("Ja, ich helfe", url)}
      ${emailThanks()}
      ${emailNote(`Der Link ist gültig bis ${expiresAt.toLocaleDateString("de-DE")}.`)}
      ${emailNote(emailFallbackLink(url))}
    `;
    try {
      const result = await sendMail({
        to: v.email,
        subject: `${event.name}: Kannst du uns helfen?`,
        html: layoutEmail(inner, "Wir brauchen deine Hilfe"),
      });
      if (result.skipped) skipped = true;
      await logActivity({ action: "shift.group_request_sent", eventId, person: v, slots: [slot] });
    } catch {
      // Nicht als gefragt anzeigen, was nie angekommen ist.
      await prisma.slotCompetingInvite.updateMany({
        where: { id: invite.id, status: CompetingInviteStatus.PENDING },
        data: { status: CompetingInviteStatus.SUPERSEDED },
      });
      failed.push(v.fullName);
    }
  }

  if (failed.length === volunteers.length) {
    return fail("Die E-Mails konnten nicht verschickt werden. Bitte prüfe die SMTP-Einstellungen.", 502);
  }
  return NextResponse.json({ ok: true, asked: volunteers.length - failed.length, failed, emailSkipped: skipped });
}
