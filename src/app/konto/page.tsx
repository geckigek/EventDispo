import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { isAdminOrPlanner } from "@/lib/event-access";
import { isMcpEnabled, listAccesses, mcpUrl } from "@/lib/mcp-access";
import { AiAccessPanel } from "./AiAccessPanel";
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

  const showAi = isAdminOrPlanner(session.user) && (await isMcpEnabled());
  return (
    <>
      <KontoClient initialUser={user} />
      {showAi && <AiAccessPanel url={mcpUrl()} rows={await listAccesses(user.id)} />}
    </>
  );
}
