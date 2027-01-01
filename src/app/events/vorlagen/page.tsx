import { requireEventCreatorPage } from "@/lib/event-creator-page";
import { listEventTemplates } from "@/lib/event-templates";
import { TemplateList } from "./TemplateList";

export default async function TemplatesPage() {
  await requireEventCreatorPage();
  return <TemplateList templates={await listEventTemplates()} />;
}
