import { NextResponse } from "next/server";
import { z } from "zod";
import { loadOpenRequests, sendOpenRequests } from "@/lib/open-requests";
import { checkPlanDay } from "@/lib/plan-day";

const postSchema = z.object({
  eventDayId: z.string().min(1),
  areaId: z.string().nullish(),
  /** Aus der angezeigten Liste, damit niemand ungesehen angefragt wird */
  code: z.string().min(1),
});

type Params = { params: Promise<{ id: string }> };

/** Wer an diesem Tag eingeteilt, aber noch nicht angefragt ist. */
export async function GET(req: Request, props: Params) {
  const { id } = await props.params;
  const { searchParams } = new URL(req.url);
  const eventDayId = searchParams.get("eventDayId") ?? "";
  const denied = await checkPlanDay(id, eventDayId);
  if (denied) return denied;
  return NextResponse.json(await loadOpenRequests(id, eventDayId, searchParams.get("areaId")));
}

/** Verschickt alle Anfragen aus der angezeigten Liste. */
export async function POST(req: Request, props: Params) {
  const { id } = await props.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { eventDayId, areaId, code } = parsed.data;
  const denied = await checkPlanDay(id, eventDayId);
  if (denied) return denied;

  const open = await loadOpenRequests(id, eventDayId, areaId);
  if (!open.mailReady) {
    return NextResponse.json({ error: "Der E-Mail-Versand ist noch nicht eingerichtet." }, { status: 409 });
  }
  if (open.code !== code) {
    return NextResponse.json(
      { error: "Der Plan hat sich inzwischen geändert. Bitte prüfe die Liste noch einmal.", changed: true },
      { status: 409 },
    );
  }
  return NextResponse.json(await sendOpenRequests(id, open.people));
}
