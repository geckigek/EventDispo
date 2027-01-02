import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { confirmForVolunteer } from "@/lib/invite-answer";
import { resolveSmtpConfig } from "@/lib/mail";
import { notifyOpenOfferBundles } from "@/lib/notify-open-bundles";
import { notifyVolunteer } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { isPastDay, sendShiftConfirmation } from "@/lib/shift-confirmation";
import { loadSlotWithEvent, slotDetails } from "@/lib/slot-context";
import { checkStationAge } from "@/lib/station-age";

const postSchema = z.object({
  /** Angezeigte Person; wurde der Platz inzwischen umbesetzt, wird nichts zugesagt. */
  volunteerId: z.string().min(1),
  sendMail: z.boolean(),
});

type Params = { params: Promise<{ slotId: string }> };

/** Die Planung trägt eine mündliche Zusage ein. */
export async function POST(req: Request, props: Params) {
  const { slotId } = await props.params;
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { volunteerId, sendMail } = parsed.data;

  const slot = await loadSlotWithEvent(slotId);
  if (!slot) return NextResponse.json({ error: "Schichtplatz nicht gefunden" }, { status: 404 });
  const { eventId, date } = slot.shift.task.area.eventDay;
  if (!(await getWritableEvent(user, eventId))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const volunteer = await prisma.volunteer.findUnique({ where: { id: volunteerId } });
  if (volunteer) {
    // Ein unbekanntes Alter wurde schon beim Einteilen bestätigt.
    const ageError = await checkStationAge([volunteer], [slot.shift.task.name], true);
    if (ageError) return ageError;
  }

  const superseded = await prisma.$transaction((tx) => confirmForVolunteer(tx, slotId, volunteerId));
  if (!superseded) {
    return NextResponse.json({ error: "Der Platz wurde inzwischen geändert." }, { status: 409 });
  }
  await logActivity({ action: "shift.confirmed_by_planner", eventId, person: volunteer, slots: [slot] });
  for (const id of superseded) await notifyOpenOfferBundles(id);

  if (volunteer && !isPastDay(date)) await notifyVolunteer(volunteer, eventId, "SHIFT_CONFIRMED", [slotDetails(slot)]);

  let mail: "none" | "sent" | "failed" | "skipped" = "none";
  if (sendMail && !isPastDay(date)) {
    if (!(await resolveSmtpConfig())) mail = "skipped";
    else mail = (await sendShiftConfirmation([slotId])) ? "sent" : "failed";
  }
  return NextResponse.json({ ok: true, mail });
}
