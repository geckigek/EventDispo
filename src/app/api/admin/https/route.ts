import { NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin-session";
import { appBaseUrl } from "@/lib/app-url";
import { getHttpsStatus } from "@/lib/https-status";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }
  return NextResponse.json(await getHttpsStatus(appBaseUrl()));
}
