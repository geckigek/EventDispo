import { AppPermission } from "@prisma/client";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { EventsSubNav } from "./EventsSubNav";

export default async function EventsLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getAppSession();
  const canCreate = !!user && (await roleHasPermission(user.role, AppPermission.EVENTS_CREATE));
  return (
    <div className="space-y-6">
      <EventsSubNav canCreate={canCreate} />
      {children}
    </div>
  );
}
