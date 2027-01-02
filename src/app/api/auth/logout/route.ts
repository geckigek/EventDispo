import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";

export async function POST() {
  const session = await getAppSession();
  if (session.user) await logActivity({ action: "auth.logout", actor: { userId: session.user.userId } });
  session.destroy();
  return NextResponse.json({ ok: true });
}
