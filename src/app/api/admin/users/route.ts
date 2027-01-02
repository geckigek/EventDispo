import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, SystemRole } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/role-labels";
import { getAdminUserId } from "@/lib/admin-session";
import { hashPassword } from "@/lib/password";
import { byName, personNameShape, userNameData } from "@/lib/person-name";
import { autoLinkByEmail } from "@/lib/volunteer-link";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const createUserSchema = z.object({
  email: z.string().email().max(320),
  ...personNameShape,
  password: z.string().min(8).max(200),
  phone: z.union([z.string().max(50), z.literal("")]).optional(),
  role: z.nativeEnum(SystemRole),
});

export async function GET() {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const [users, unlinkedVolunteers] = await Promise.all([
    prisma.user.findMany({
      orderBy: byName,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        name: true,
        role: true,
        phone: true,
        createdAt: true,
        emailSelfChangedAt: true,
        volunteer: { select: { id: true, fullName: true, email: true } },
      },
    }),
    prisma.volunteer.findMany({
      where: { userId: null },
      orderBy: byName,
      select: { id: true, firstName: true, lastName: true, fullName: true, email: true },
    }),
  ]);

  return NextResponse.json({ users, unlinkedVolunteers, currentUserId: adminId });
}

export async function POST(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ungültige Daten", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const phone =
    parsed.data.phone === undefined || parsed.data.phone === "" ? null : parsed.data.phone.trim() || null;

  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email,
        ...userNameData(parsed.data),
        passwordHash,
        phone,
        role: parsed.data.role,
      },
      select: { id: true, email: true, name: true, role: true, phone: true, createdAt: true },
    });
    const linked = await prisma.$transaction((tx) => autoLinkByEmail(tx, email));
    await logActivity({ action: "admin.user_created", account: user.name, details: `Rolle: ${ROLE_LABELS[user.role]}` });
    return NextResponse.json({ ok: true, user, linked }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "Diese E-Mail-Adresse ist bereits registriert." }, { status: 409 });
    }
    throw e;
  }
}
