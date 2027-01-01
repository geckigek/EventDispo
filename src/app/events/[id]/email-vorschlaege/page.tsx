import { requireEventPlanner } from "@/lib/event-subpage-data";
import EventEmailProposalsClient from "./EventEmailProposalsClient";

export default async function EventEmailProposalsPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await requireEventPlanner(params.id);

  return <EventEmailProposalsClient event={ctx.event} rosterVolunteers={ctx.rosterVolunteers} />;
}
