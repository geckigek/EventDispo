import { AppPermission } from "@prisma/client";
import { requireEventPlanner } from "@/lib/event-subpage-data";
import { roleHasPermission } from "@/lib/permissions";
import EventSettingsClient from "./EventSettingsClient";

export default async function EventSettingsPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await requireEventPlanner(params.id);

  const canSaveTemplate = await roleHasPermission(ctx.role, AppPermission.EVENTS_CREATE);

  return <EventSettingsClient event={ctx.event} canWrite={ctx.canWrite} canSaveTemplate={canSaveTemplate} />;
}
