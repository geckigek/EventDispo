import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/api-session";
import { loadNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  return NextResponse.json(await loadNotifications(user));
}

/** Markiert alle eigenen Neuigkeiten als gelesen. Offene Aufgaben bleiben, bis sie erledigt sind. */
export async function PATCH() {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  await prisma.notification.updateMany({ where: { userId: user.userId, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
