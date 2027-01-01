import { NextResponse } from "next/server";
import { cancelShiftByToken, loadCancelLink } from "@/lib/shift-confirmation";

type Params = { params: Promise<{ token: string }> };

/** Nur Anzeige: Mailprogramme rufen Links teils automatisch auf, abgesagt wird erst per POST. */
export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const loaded = await loadCancelLink(params.token);
  if (!loaded) {
    return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
  }
  const { state, volunteerName, eventName, slot, hint } = loaded;
  return NextResponse.json({ state, volunteerName, eventName, slot, hint });
}

export async function POST(_req: Request, props: Params) {
  const params = await props.params;
  try {
    const state = await cancelShiftByToken(params.token);
    if (!state) {
      return NextResponse.json({ error: "Link ungültig" }, { status: 404 });
    }
    return NextResponse.json({ state }, { status: state === "cancelled" ? 200 : 409 });
  } catch (e) {
    console.error("[absage]", e);
    return NextResponse.json({ error: "Absage konnte nicht gespeichert werden." }, { status: 500 });
  }
}
