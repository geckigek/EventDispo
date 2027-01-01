import { loadGeneralSignupOverviewForEvent } from "@/lib/general-signup-roster";
import { loadEventSubpageContext } from "@/lib/event-subpage-data";
import EventSchichtplanClient from "./EventSchichtplanClient";

export default async function EventSchichtplanPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await loadEventSubpageContext(params.id);
  const generalSignupBlocks = await loadGeneralSignupOverviewForEvent(params.id);

  if (!ctx.canWrite) {
    for (const block of generalSignupBlocks)
      for (const section of block.sections) section.entries.forEach((e) => (e.email = ""));
  }

  return (
    <EventSchichtplanClient
      event={ctx.event}
      canPlan={ctx.canPlan}
      canWrite={ctx.canWrite}
      myVolunteerId={ctx.dispoSession.myVolunteerId}
      allowSelfSignup={ctx.dispoSession.allowSelfSignup}
      pendingSelfSignups={ctx.pendingSelfSignups}
      generalSignupBlocks={generalSignupBlocks}
    />
  );
}
