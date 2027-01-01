import { notFound } from "next/navigation";
import { requireEventCreatorPage } from "@/lib/event-creator-page";
import { toTemplateData } from "@/lib/event-templates";
import { prisma } from "@/lib/prisma";
import { TemplateEditor } from "./TemplateEditor";

export default async function TemplatePage(props: { params: Promise<{ templateId: string }> }) {
  const params = await props.params;
  await requireEventCreatorPage();
  const row = await prisma.eventTemplate.findUnique({ where: { id: params.templateId } });
  if (!row) notFound();
  return <TemplateEditor template={toTemplateData(row)} />;
}
