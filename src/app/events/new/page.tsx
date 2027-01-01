import { SystemRole } from "@prisma/client";
import { requireEventCreatorPage } from "@/lib/event-creator-page";
import { listEventTemplates } from "@/lib/event-templates";
import { prisma } from "@/lib/prisma";
import { NewEventForm } from "./NewEventForm";

export default async function NewEventPage(props: { searchParams: Promise<{ vorlage?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireEventCreatorPage();
  const [templates, events] = await Promise.all([
    listEventTemplates(),
    prisma.event.findMany({
      where: user.role === SystemRole.ADMIN ? {} : { createdById: user.userId },
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, startDate: true },
    }),
  ]);
  return (
    <NewEventForm
      templates={templates}
      events={events.map((e) => ({ id: e.id, name: e.name, startDate: e.startDate.toISOString().slice(0, 10) }))}
      initialTemplateId={templates.find((t) => t.id === searchParams.vorlage)?.id}
    />
  );
}
