import { SystemRole } from "@prisma/client";
import { EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import { loadGeneralSignupOverviewForEvent } from "@/lib/general-signup-roster";
import { loadEventSubpageContext } from "@/lib/event-subpage-data";
import EventSchichtplanClient from "./EventSchichtplanClient";

export default async function EventSchichtplanPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await loadEventSubpageContext(params.id);
  const isHelper = ctx.role === SystemRole.HELPER;
  // Die Übersicht besteht aus Namen und ist deshalb nichts für Helfer; die Plätze stehen auch im Raster.
  const generalSignupBlocks = isHelper ? [] : await loadGeneralSignupOverviewForEvent(params.id);

  if (!ctx.canWrite) {
    for (const block of generalSignupBlocks)
      for (const section of block.sections) section.entries.forEach((e) => (e.email = ""));
  }

  const { allowSelfSignup, myVolunteerId } = ctx.dispoSession;
  const signupHint =
    !isHelper || allowSelfSignup
      ? null
      : !myVolunteerId
        ? "Du kannst noch keine Schichten anfragen, weil dein Konto keinem Helfer-Eintrag zugeordnet ist. Bitte wende dich an die Planung."
        : `Du kannst gerade keine Schichten anfragen, weil die Anmeldung nicht offen ist (Status: ${EVENT_LIFECYCLE_LABELS[ctx.event.lifecycleStatus]}).`;

  return (
    <EventSchichtplanClient
      event={ctx.event}
      canPlan={ctx.canPlan}
      canWrite={ctx.canWrite}
      myVolunteerId={myVolunteerId}
      allowSelfSignup={allowSelfSignup}
      pendingSelfSignups={ctx.pendingSelfSignups}
      signupHint={signupHint}
      generalSignupBlocks={generalSignupBlocks}
    />
  );
}
