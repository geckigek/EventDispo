import { NextResponse } from "next/server";
import { AppPermission } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { parseVolunteerExcel } from "@/lib/volunteers-excel";
import { roleHasPermission } from "@/lib/permissions";
import { joinName, userNameData, volunteerNameData } from "@/lib/person-name";
import { autoLinkByEmail } from "@/lib/volunteer-link";

export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const can = await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_IMPORT);
  if (!can) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Datei fehlt (file)" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  let parsed: ReturnType<typeof parseVolunteerExcel>;
  try {
    parsed = parseVolunteerExcel(buf);
  } catch {
    return NextResponse.json({ error: "Excel-Datei konnte nicht gelesen werden" }, { status: 400 });
  }

  const { rows, skippedRows } = parsed;

  let linkedCount = 0;
  for (const r of rows) {
    const phone = r.phone ?? undefined;
    await prisma.$transaction(async (tx) => {
      const existing = await tx.volunteer.findUnique({
        where: { email: r.email },
        select: { id: true, userId: true, firstName: true, lastName: true, fullName: true },
      });
      if (!existing) {
        await tx.volunteer.create({ data: { ...volunteerNameData(r), email: r.email, phone: r.phone ?? null } });
        if (await autoLinkByEmail(tx, r.email)) linkedCount += 1;
        return;
      }
      // Bestehende Einträge nicht neu verknüpfen, sonst würde ein Import von Admins gelöste Verknüpfungen wiederherstellen.
      // Steht der Name in nur einer Spalte, bleibt eine von Hand korrigierte Aufteilung erhalten.
      const name = r.nameIsSplit && joinName(r) === existing.fullName ? existing : r;
      await tx.volunteer.update({ where: { id: existing.id }, data: { ...volunteerNameData(name), phone } });
      if (existing.userId) {
        await tx.user.update({ where: { id: existing.userId }, data: { ...userNameData(name), phone } });
      }
    });
  }

  await logActivity({ action: "volunteer.imported", details: `${rows.length} Einträge aus Excel` });
  return NextResponse.json({
    imported: rows.length,
    skippedRows,
    message: `${rows.length} Helfer im globalen Pool aktualisiert bzw. angelegt.${
      linkedCount > 0 ? ` ${linkedCount} davon mit einem Benutzerkonto verknüpft.` : ""
    }`,
  });
}
