// Legt beim Containerstart den ersten Administrator an, solange noch keiner existiert.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

try {
  const admins = await prisma.user.count({ where: { role: "ADMIN" } });
  if (admins === 0) {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD ?? "";
    if (!email || password.length < 10) {
      throw new Error(
        "Es gibt noch keinen Administrator. Bitte ADMIN_EMAIL und ADMIN_PASSWORD (mindestens 10 Zeichen) setzen.",
      );
    }
    await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 12),
        lastName: "Administrator",
        name: "Administrator",
        role: "ADMIN",
      },
    });
    console.log(`Administrator ${email} angelegt.`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
