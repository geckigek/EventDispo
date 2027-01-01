import { requireEventPlanner } from "@/lib/event-subpage-data";
import EventFreigabeClient from "./EventFreigabeClient";

export default async function EventFreigabePage({ params }: { params: { id: string } }) {
  const ctx = await requireEventPlanner(params.id);

  return <EventFreigabeClient event={ctx.event} />;
}
