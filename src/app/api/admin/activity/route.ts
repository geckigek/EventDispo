import { NextResponse } from "next/server";
import { loadActivity } from "@/lib/activity-log";
import { getAdminUserId } from "@/lib/admin-session";

export async function GET(req: Request) {
  if (!(await getAdminUserId())) return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  const page = await loadActivity(new URL(req.url).searchParams);
  return page ? NextResponse.json(page) : NextResponse.json({ error: "Ungültiger Filter" }, { status: 400 });
}
