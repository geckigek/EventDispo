import { requireEventPlanner } from "@/lib/event-subpage-data";
import { loadInfoMail, loadInfoMailPeople } from "@/lib/info-mail";
import { prisma } from "@/lib/prisma";
import EventFreigabeClient from "./EventFreigabeClient";

export default async function EventFreigabePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await requireEventPlanner(params.id);
  const [event, { recipients, waiting }] = await Promise.all([
    prisma.event.findUniqueOrThrow({ where: { id: params.id } }),
    loadInfoMailPeople(params.id),
  ]);

  return (
    <EventFreigabeClient
      event={ctx.event}
      infoMail={{
        initialText: await loadInfoMail(event),
        recipientCount: recipients.length,
        waiting: waiting.map((p) => p.fullName),
      }}
    />
  );
}
