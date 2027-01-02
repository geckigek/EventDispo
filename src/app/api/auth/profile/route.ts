import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { hashPassword, verifyPassword } from "@/lib/password";
import { personNameShape, userNameData, volunteerNameData } from "@/lib/person-name";

const patchSchema = z
  .object({
    name: z.object(personNameShape).optional(),
    email: z.string().email().max(320).optional(),
    phone: z.union([z.string().max(50), z.literal("")]).optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8).max(200).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword && !data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        message: "Aktuelles Passwort erforderlich",
        path: ["currentPassword"],
      });
    }
  });

export async function PATCH(req: Request) {
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ungültige Daten", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { name, email, phone, currentPassword, newPassword } = parsed.data;

  if (name === undefined && email === undefined && phone === undefined && newPassword === undefined) {
    return NextResponse.json({ error: "Keine Änderungen" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.userId },
    include: { volunteer: { select: { id: true, email: true } } },
  });
  if (!user) {
    return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
  }

  const emailNorm = email?.trim().toLowerCase();
  const emailChanging = emailNorm !== undefined && emailNorm !== user.email.toLowerCase();

  if (emailChanging || newPassword) {
    if (!currentPassword?.length) {
      return NextResponse.json(
        { error: "Zum Ändern von E-Mail oder Passwort bitte das aktuelle Passwort eingeben." },
        { status: 400 },
      );
    }
    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "Aktuelles Passwort ist falsch." }, { status: 400 });
    }
  }

  if (emailNorm) {
    const taken = await prisma.user.findFirst({
      where: { email: emailNorm, NOT: { id: user.id } },
      select: { id: true },
    });
    if (taken) {
      return NextResponse.json({ error: "Diese E-Mail-Adresse wird bereits verwendet." }, { status: 409 });
    }
  }

  // Helfer-Eintrag nur mitziehen, wenn beide Adressen bisher gleich waren.
  const syncVolunteerEmail = emailChanging && user.volunteer?.email === user.email.toLowerCase();
  if (syncVolunteerEmail) {
    const takenVolunteer = await prisma.volunteer.findUnique({ where: { email: emailNorm }, select: { id: true } });
    if (takenVolunteer) {
      return NextResponse.json(
        { error: "Diese E-Mail-Adresse gehört bereits zu einem anderen Helfer-Eintrag. Bitte wende dich an die Planung." },
        { status: 409 },
      );
    }
  }

  let passwordHash = user.passwordHash;
  if (newPassword) {
    passwordHash = await hashPassword(newPassword);
  }

  const phoneVal = phone === undefined ? undefined : phone === "" ? null : phone.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        ...(name && userNameData(name)),
        ...(emailChanging ? { email: emailNorm, emailSelfChangedAt: new Date() } : {}),
        ...(phoneVal !== undefined ? { phone: phoneVal } : {}),
        ...(newPassword ? { passwordHash, sessionVersion: { increment: 1 } } : {}),
      },
    });

    if (emailChanging || newPassword) {
      // Ein noch offener Link ging an die alte Adresse oder ist überholt.
      await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
    }

    if (user.volunteer) {
      await tx.volunteer.update({
        where: { id: user.volunteer.id },
        data: {
          ...(name && volunteerNameData(name)),
          ...(syncVolunteerEmail ? { email: emailNorm } : {}),
          ...(phoneVal !== undefined ? { phone: phoneVal } : {}),
        },
      });
    }
  });

  const changed = [name && "Name", emailChanging && "E-Mail", phone !== undefined && "Telefon", newPassword && "Passwort"];
  await logActivity({
    action: "auth.profile",
    actor: { userId: user.id },
    details: `Geändert: ${changed.filter(Boolean).join(", ")}`,
  });

  const fresh = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, firstName: true, lastName: true, name: true, role: true, phone: true, sessionVersion: true },
  });
  if (!fresh) {
    return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
  }

  const { sessionVersion, ...profile } = fresh;
  if (newPassword) {
    // Andere Geräte werden abgemeldet, dieses bleibt angemeldet.
    session.user.sessionVersion = sessionVersion;
    await session.save();
  }

  return NextResponse.json({ user: profile, message: "Profil gespeichert." });
}
