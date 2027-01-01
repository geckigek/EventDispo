import { NextResponse } from "next/server";
import { getSiteBranding } from "@/lib/branding";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const branding = await getSiteBranding();
  return NextResponse.json(branding);
}
