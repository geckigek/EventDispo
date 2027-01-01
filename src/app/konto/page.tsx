import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import KontoClient from "./KontoClient";

export default async function KontoPage() {
  const session = await getAppSession();
  if (!session.user) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.userId },
    select: { id: true, email: true, firstName: true, lastName: true, role: true, phone: true },
  });

  if (!user) {
    redirect("/login");
  }

  return <KontoClient initialUser={user} />;
}
