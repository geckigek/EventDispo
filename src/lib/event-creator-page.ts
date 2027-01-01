import { redirect } from "next/navigation";
import { AppPermission } from "@prisma/client";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";

/** Für Seiten rund um das Anlegen von Veranstaltungen und Vorlagen. */
export async function requireEventCreatorPage() {
  const { user } = await getAppSession();
  if (!user) redirect("/login");
  if (!(await roleHasPermission(user.role, AppPermission.EVENTS_CREATE))) redirect("/events");
  return user;
}
