import { AppPermission } from "@prisma/client";
import { requireEventPlanner } from "@/lib/event-subpage-data";
import { roleHasPermission } from "@/lib/permissions";
import EventSettingsClient from "./EventSettingsClient";

export default async function EventSettingsPage({ params }: { params: { id: string } }) {
  const ctx = await requireEventPlanner(params.id);

  const canSaveTemplate = await roleHasPermission(ctx.role, AppPermission.EVENTS_CREATE);

  return <EventSettingsClient event={ctx.event} canWrite={ctx.canWrite} canSaveTemplate={canSaveTemplate} />;
}
