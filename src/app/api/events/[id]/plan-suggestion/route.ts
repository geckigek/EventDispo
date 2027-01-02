import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { loadProposal, planChoicesSchema, removeProposal } from "@/lib/plan-proposal";
import { applyPlan, suggestPlan } from "@/lib/plan-suggest";
import { prisma } from "@/lib/prisma";
import { isPastDay } from "@/lib/shift-confirmation";

const postSchema = z.object({
  eventDayId: z.string().min(1),
  assignments: planChoicesSchema,
  /** Geprüfter Vorschlag einer KI; er ist damit erledigt. */
  proposalId: z.string().optional(),
});

type Params = { params: Promise<{ id: string }> };

/** Fehlerantwort, wenn für diesen Tag nicht geplant werden darf, sonst null. */
async function checkDay(eventId: string, eventDayId: string): Promise<NextResponse | null> {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await getWritableEvent(user, eventId))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const day = await prisma.eventDay.findFirst({ where: { id: eventDayId, eventId }, select: { date: true } });
  if (!day) return NextResponse.json({ error: "Tag nicht gefunden" }, { status: 404 });
  if (isPastDay(day.date)) return NextResponse.json({ error: "Dieser Tag ist schon vorbei." }, { status: 409 });
  return null;
}

/** Vorschlag für die freien Plätze eines Tages, mit proposal=1 der abgelegte einer KI. Speichert nichts. */
export async function GET(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkDay(id, eventDayId);
  if (denied) return denied;
  if (!searchParams.has("proposal")) {
    return NextResponse.json(await suggestPlan(id, eventDayId, { areaId: searchParams.get("areaId") }));
  }
  const proposal = await loadProposal(eventDayId);
  if (!proposal) return NextResponse.json({ error: "Diesen Vorschlag gibt es nicht mehr." }, { status: 404 });
  const { choices, ...info } = proposal;
  return NextResponse.json({ ...(await suggestPlan(id, eventDayId, {}, choices)), proposal: info });
}

/** Übernimmt die von der Planung freigegebenen Einteilungen, ohne E-Mails zu verschicken. */
export async function POST(req: Request, props: Params) {
  const { id } = await props.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { eventDayId, assignments, proposalId } = parsed.data;
  const denied = await checkDay(id, eventDayId);
  if (denied) return denied;

  const entered = await applyPlan(id, eventDayId, assignments);
  const saved = entered.length;
  for (const { slotId, volunteerId } of entered) {
    await logActivity({
      action: "shift.assigned",
      eventId: id,
      personId: volunteerId,
      slotIds: [slotId],
      details: proposalId ? "Aus dem Vorschlag einer KI" : "Aus „Plan vorschlagen“",
    });
  }
  if (proposalId) await removeProposal(proposalId, eventDayId);
  return NextResponse.json({ saved, skipped: assignments.length - saved });
}

/** Verwirft den abgelegten Vorschlag einer KI. */
export async function DELETE(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkDay(id, eventDayId);
  if (denied) return denied;
  await removeProposal(searchParams.get("proposalId") ?? "", eventDayId);
  return NextResponse.json({ ok: true });
}
