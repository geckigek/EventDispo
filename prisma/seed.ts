import { AppPermission, PrismaClient, SystemRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  await prisma.appSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
  });

  const plannerPerms: AppPermission[] = [
    AppPermission.VOLUNTEERS_POOL_VIEW,
    AppPermission.VOLUNTEERS_POOL_MANAGE,
    AppPermission.VOLUNTEERS_POOL_IMPORT,
    AppPermission.EVENTS_CREATE,
    AppPermission.EVENT_DISPOSITION_EDIT,
  ];
  await prisma.rolePermission.createMany({
    data: plannerPerms.map((permission) => ({
      role: SystemRole.EVENT_PLANNER,
      permission,
    })),
    skipDuplicates: true,
  });

  const eventAdminPerms: AppPermission[] = [
    AppPermission.EVENTS_CREATE,
    AppPermission.EVENT_DISPOSITION_EDIT,
    AppPermission.EVENT_DELETE,
  ];
  await prisma.rolePermission.createMany({
    data: eventAdminPerms.map((permission) => ({
      role: SystemRole.EVENT_ADMIN,
      permission,
    })),
    skipDuplicates: true,
  });

  const password = await bcrypt.hash("admin123", 12);
  await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      email: "admin@example.com",
      passwordHash: password,
      lastName: "Administrator",
      name: "Administrator",
      role: SystemRole.ADMIN,
    },
  });

  const plannerPass = await bcrypt.hash("planer123", 12);
  await prisma.user.upsert({
    where: { email: "planer@example.com" },
    update: {},
    create: {
      email: "planer@example.com",
      passwordHash: plannerPass,
      firstName: "Eventplaner",
      lastName: "Demo",
      name: "Eventplaner Demo",
      role: SystemRole.EVENT_PLANNER,
    },
  });

  const eventAdminPass = await bcrypt.hash("eventadmin123", 12);
  await prisma.user.upsert({
    where: { email: "eventadmin@example.com" },
    update: {},
    create: {
      email: "eventadmin@example.com",
      passwordHash: eventAdminPass,
      firstName: "Event-Admin",
      lastName: "Demo",
      name: "Event-Admin Demo",
      role: SystemRole.EVENT_ADMIN,
    },
  });

  console.log(
    "Seed OK: admin@example.com / admin123, planer@example.com / planer123, eventadmin@example.com / eventadmin123",
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
