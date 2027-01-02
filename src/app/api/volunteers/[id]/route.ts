import { NextResponse } from "next/server";
import { z } from "zod";
import { AppPermission, Prisma, SystemRole } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { personNameShape, userNameData, volunteerNameData } from "@/lib/person-name";
import { autoLinkByEmail } from "@/lib/volunteer-link";

const patchSchema = z
  .object({
    name: z.object(personNameShape).optional(),
    email: z.string().email().max(320).transform((s) => s.trim().toLowerCase()).optional(),
    phone: z.union([z.string().max(50), z.literal(""), z.null()]).optional(),
  })
  .refine((d) => d.name !== undefined || d.email !== undefined || d.phone !== undefined, {
    message: "Mindestens ein Feld zum Aktualisieren erforderlich",
  });

type RouteCtx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, props: RouteCtx) {
  const params = await props.params;
  const session = await getAppSession();
  if (!session.user) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  const can = await roleHasPermission(session.user.role, AppPermission.VOLUNTEERS_POOL_MANAGE);
  if (!can) {
    return NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ungültige Daten", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const volunteer = await prisma.volunteer.findUnique({
    where: { id: params.id },
    include: { user: { select: { id: true, email: true, role: true } } },
  });
  if (!volunteer) {
    return NextResponse.json({ error: "Helfer nicht gefunden" }, { status: 404 });
  }

  const { name, email: emailNorm, phone: phoneRaw } = parsed.data;

  let phoneVal: string | null | undefined;
  if (phoneRaw !== undefined) {
    if (phoneRaw === null) {
      phoneVal = null;
    } else {
      const t = phoneRaw.trim();
      phoneVal = t === "" ? null : t;
    }
  }

  if (emailNorm !== undefined && emailNorm !== volunteer.email) {
    const otherVol = await prisma.volunteer.findFirst({
      where: { email: emailNorm, NOT: { id: volunteer.id } },
      select: { id: true },
    });
    if (otherVol) {
      return NextResponse.json(
        { error: "Diese E-Mail-Adresse ist bereits im Helfer-Pool eingetragen." },
        { status: 409 },
      );
    }
  }

  const emailChanged = emailNorm !== undefined && emailNorm !== volunteer.email;
  // Login-E-Mail nur mitziehen, wenn beide bisher gleich waren (sonst nutzt die Person bewusst zwei Adressen).
  // Die Login-E-Mail von Planern und Admins dürfen nur Admins ändern.
  const syncLoginEmail =
    emailChanged &&
    volunteer.user?.email.toLowerCase() === volunteer.email &&
    (volunteer.user.role === SystemRole.HELPER || session.user.role === SystemRole.ADMIN);

  if (syncLoginEmail) {
    const otherUser = await prisma.user.findFirst({
      where: { email: emailNorm, NOT: { id: volunteer.user?.id } },
      select: { id: true },
    });
    if (otherUser) {
      return NextResponse.json(
        { error: "Diese E-Mail-Adresse wird bereits von einem anderen Benutzerkonto verwendet." },
        { status: 409 },
      );
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.volunteer.update({
        where: { id: volunteer.id },
        data: {
          ...(name && volunteerNameData(name)),
          ...(emailNorm !== undefined ? { email: emailNorm } : {}),
          ...(phoneRaw !== undefined ? { phone: phoneVal } : {}),
        },
      });

      if (volunteer.userId) {
        await tx.user.update({
          where: { id: volunteer.userId },
          data: {
            ...(name && userNameData(name)),
            ...(syncLoginEmail ? { email: emailNorm, emailSelfChangedAt: null } : {}),
            ...(phoneRaw !== undefined ? { phone: phoneVal } : {}),
          },
        });
      } else if (emailChanged) {
        await autoLinkByEmail(tx, emailNorm);
      }
    });

    const fresh = await prisma.volunteer.findUnique({
      where: { id: volunteer.id },
      select: { id: true, firstName: true, lastName: true, fullName: true, email: true, phone: true },
    });

    const changed = [name && "Name", emailChanged && "E-Mail", phoneRaw !== undefined && phoneVal !== volunteer.phone && "Telefon"];
    await logActivity({
      action: "volunteer.updated",
      person: fresh,
      details: changed.some(Boolean) ? `Geändert: ${changed.filter(Boolean).join(", ")}` : null,
    });
    return NextResponse.json({ volunteer: fresh, message: "Helfer gespeichert." });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "E-Mail-Adresse bereits vergeben (Helfer-Pool oder Benutzerkonto)." },
        { status: 409 },
      );
    }
    throw e;
  }
}
