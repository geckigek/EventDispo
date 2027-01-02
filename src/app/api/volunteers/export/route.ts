import { AppPermission } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { exportVolunteers } from "@/lib/volunteer-transfer";

const bodySchema = z.object({
  /** Fehlt = alle */
  ids: z.array(z.string().min(1)).min(1).max(5000).optional(),
  profile: z.boolean(),
});

/** Helfer als YAML-Datei. POST, weil eine lange Auswahl nicht in eine Adresse passt. */
export async function POST(req: Request) {
  const { user } = await getAppSession();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  if (!(await roleHasPermission(user.role, AppPermission.VOLUNTEERS_POOL_VIEW))) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Daten" }, { status: 400 });
  const { ids, profile } = parsed.data;

  const { yaml, count } = await exportVolunteers(ids, profile);
  await logActivity({
    action: "volunteer.exported",
    personId: ids?.length === 1 ? ids[0] : undefined,
    details: `${count === 1 ? "1 Eintrag" : `${count} Einträge`} als YAML, ${profile ? "mit" : "ohne"} Profil`,
  });
  return new NextResponse(yaml, {
    headers: {
      "Content-Type": "application/yaml; charset=utf-8",
      "Content-Disposition": 'attachment; filename="helfer.yaml"',
      "Cache-Control": "private, no-store",
    },
  });
}
