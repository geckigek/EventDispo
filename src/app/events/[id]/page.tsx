import { redirect } from "next/navigation";
import { loadEventSubpageContext } from "@/lib/event-subpage-data";
import { loadDayStaffing } from "@/lib/staffing";
import EventOverviewClient from "./EventOverviewClient";
import { EventStaffing } from "./EventStaffing";

export default async function EventPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await loadEventSubpageContext(params.id);

  // Übersicht und Einstellungen sind für die Planung; alle anderen wollen direkt zu den Schichten.
  if (!ctx.canPlan) redirect(`/events/${params.id}/schichtplan`);

  const staffing = await loadDayStaffing({ id: params.id });

  return (
    <EventOverviewClient
      event={ctx.event}
      canPlan={ctx.canPlan}
      staffing={<EventStaffing eventId={params.id} days={staffing} />}
      canDeleteEvent={ctx.canDeleteEvent}
    />
  );
}
