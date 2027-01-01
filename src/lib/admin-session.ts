import { SystemRole } from "@prisma/client";
import { getAppSession } from "@/lib/api-session";

export async function getAdminUserId(): Promise<string | null> {
  const session = await getAppSession();
  if (!session.user || session.user.role !== SystemRole.ADMIN) return null;
  return session.user.userId;
}
