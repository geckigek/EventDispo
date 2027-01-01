import { requireEventPlanner } from "@/lib/event-subpage-data";
import EventEmailProposalsClient from "./EventEmailProposalsClient";

export default async function EventEmailProposalsPage({ params }: { params: { id: string } }) {
  const ctx = await requireEventPlanner(params.id);

  return <EventEmailProposalsClient event={ctx.event} rosterVolunteers={ctx.rosterVolunteers} />;
}
