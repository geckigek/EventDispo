import { AppPermission } from "@prisma/client";
import { requireEventPlanner } from "@/lib/event-subpage-data";
import { resolveSmtpConfig } from "@/lib/mail";
import { roleHasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import EventSettingsClient from "./EventSettingsClient";

export default async function EventSettingsPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const ctx = await requireEventPlanner(params.id);

  const [canSaveTemplate, { replacementMode }, smtp] = await Promise.all([
    roleHasPermission(ctx.role, AppPermission.EVENTS_CREATE),
    prisma.event.findUniqueOrThrow({ where: { id: params.id }, select: { replacementMode: true } }),
    resolveSmtpConfig(),
  ]);

  return (
    <EventSettingsClient
      event={ctx.event}
      canWrite={ctx.canWrite}
      canSaveTemplate={canSaveTemplate}
      replacementMode={replacementMode}
      smtpReady={smtp !== null}
    />
  );
}
