import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPlanDay } from "@/lib/plan-day";
import { acceptPlan, loadProposal, planChoicesSchema, removeProposal } from "@/lib/plan-proposal";
import { suggestPlan } from "@/lib/plan-suggest";

const postSchema = z.object({
  eventDayId: z.string().min(1),
  assignments: planChoicesSchema,
  /** Geprüfter Vorschlag einer KI; er ist damit erledigt. */
  proposalId: z.string().optional(),
});

type Params = { params: Promise<{ id: string }> };

/** Vorschlag für die freien Plätze eines Tages, mit proposal=1 der abgelegte einer KI. Speichert nichts. */
export async function GET(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkPlanDay(id, eventDayId);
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
  const denied = await checkPlanDay(id, eventDayId);
  if (denied) return denied;

  const saved = await acceptPlan(id, eventDayId, assignments, proposalId);
  return NextResponse.json({ saved, skipped: assignments.length - saved });
}

/** Verwirft den abgelegten Vorschlag einer KI. */
export async function DELETE(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkPlanDay(id, eventDayId);
  if (denied) return denied;
  await removeProposal(searchParams.get("proposalId") ?? "", eventDayId);
  return NextResponse.json({ ok: true });
}
