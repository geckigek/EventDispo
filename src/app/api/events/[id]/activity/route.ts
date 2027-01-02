import { NextResponse } from "next/server";
import { loadActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await getWritableEvent(user, id))) return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  const page = await loadActivity(new URL(req.url).searchParams, id);
  return page ? NextResponse.json(page) : NextResponse.json({ error: "Ungültiger Filter" }, { status: 400 });
}
