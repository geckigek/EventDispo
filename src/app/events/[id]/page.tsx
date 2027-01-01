import { redirect } from "next/navigation";
import { loadEventSubpageContext } from "@/lib/event-subpage-data";
import EventOverviewClient from "./EventOverviewClient";

export default async function EventPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await loadEventSubpageContext(params.id);

  // Übersicht und Einstellungen sind für die Planung; alle anderen wollen direkt zu den Schichten.
  if (!ctx.canPlan) redirect(`/events/${params.id}/schichtplan`);

  return (
    <EventOverviewClient
      event={ctx.event}
      canPlan={ctx.canPlan}
      canManageLifecycle={ctx.canManageLifecycle}
      canDeleteEvent={ctx.canDeleteEvent}
    />
  );
}
