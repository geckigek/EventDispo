import { requireEventPlanner } from "@/lib/event-subpage-data";
import EventFreigabeClient from "./EventFreigabeClient";

export default async function EventFreigabePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await requireEventPlanner(params.id);

  return <EventFreigabeClient event={ctx.event} />;
}
