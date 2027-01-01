import { NextResponse } from "next/server";
import { SystemRole } from "@prisma/client";
import { getAppSession } from "@/lib/api-session";
import { prisma } from "@/lib/prisma";

/** Trennt einen eigenen Zugang; Administratoren dürfen alle trennen. */
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { id } = await props.params;
  const { count } = await prisma.mcpAccess.deleteMany({
    where: { id, ...(user.role === SystemRole.ADMIN ? {} : { userId: user.userId }) },
  });
  if (count === 0) return NextResponse.json({ error: "Zugang nicht gefunden" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
