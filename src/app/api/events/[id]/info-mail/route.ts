import { EventLifecycleStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { getAppSession } from "@/lib/api-session";
import { getWritableEvent } from "@/lib/event-access";
import { EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import { calendarFiles, loadInfoMailPeople, renderInfoMail } from "@/lib/info-mail";
import { infoMailSchema, MAX_ATTACHMENT_BYTES } from "@/lib/info-mail-text";
import { resolveSmtpConfig, sendMail } from "@/lib/mail";
import { loadMailLogo } from "@/lib/mail-logo";
import { planAttachment } from "@/lib/pdf-day";
import { prisma } from "@/lib/prisma";

const LOGO_CID = "logo@eventdispo";

const sendSchema = z.object({
  text: infoMailSchema,
  planDayIds: z.array(z.string()).max(60),
  /** Nur diese Personen, nachdem der erste Versand bei ihnen gescheitert ist */
  onlyIds: z.array(z.string()).min(1).optional(),
});

type Params = { params: Promise<{ id: string }> };

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function findEvent(id: string) {
  const { user } = await getAppSession();
  if (!user) return fail("Nicht angemeldet", 401);
  return (await getWritableEvent(user, id)) ?? fail("Keine Berechtigung", 403);
}

/** Speichert die Texte, ohne etwas zu verschicken. */
export async function PUT(req: Request, props: Params) {
  const event = await findEvent((await props.params).id);
  if (event instanceof NextResponse) return event;
  const parsed = infoMailSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Bitte prüfe Betreff und Textlängen.", 400);
  await prisma.event.update({ where: { id: event.id }, data: { infoMail: parsed.data } });
  return NextResponse.json({ ok: true });
}

/** Eigene PDF-Anhänge aus dem Formular; eine Zeichenkette ist eine Fehlermeldung. */
async function readFiles(form: FormData) {
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_ATTACHMENT_BYTES) {
    return "Die Anhänge sind zusammen größer als 10 MB.";
  }
  const attachments = [];
  for (const file of files) {
    const content = Buffer.from(await file.arrayBuffer());
    if (content.subarray(0, 5).toString("latin1") !== "%PDF-") return `„${file.name}“ ist keine PDF-Datei.`;
    attachments.push({ filename: file.name, content, contentType: "application/pdf" });
  }
  return attachments;
}

/** Verschickt die Infomail an alle, die fest zugesagt haben. */
export async function POST(req: Request, props: Params) {
  const event = await findEvent((await props.params).id);
  if (event instanceof NextResponse) return event;

  const form = await req.formData().catch(() => null);
  let data: unknown = null;
  try {
    data = JSON.parse(String(form?.get("data")));
  } catch {}
  const parsed = sendSchema.safeParse(data);
  if (!form || !parsed.success) return fail("Bitte prüfe Betreff und Textlängen.", 400);
  const { text, planDayIds, onlyIds } = parsed.data;
  const files = await readFiles(form);
  if (typeof files === "string") return fail(files, 400);

  const needed = onlyIds ? EventLifecycleStatus.SCHEDULES_SENT : EventLifecycleStatus.PLANNING_COMPLETE;
  if (event.lifecycleStatus !== needed) {
    return fail(`Die Infomail geht nur im Status „${EVENT_LIFECYCLE_LABELS[needed]}“.`, 409);
  }
  if (!(await resolveSmtpConfig())) return fail("Der E-Mail-Versand ist noch nicht eingerichtet.", 409);

  const { recipients: all } = await loadInfoMailPeople(event.id);
  const recipients = onlyIds ? all.filter((p) => onlyIds.includes(p.id)) : all;
  if (recipients.length === 0) return fail("Noch hat niemand eine Schicht zugesagt.", 409);

  const [logo, plans] = await Promise.all([
    loadMailLogo(),
    Promise.all(planDayIds.map((dayId) => planAttachment(event, dayId))),
  ]);
  const documents = [...plans.filter((p) => p !== null), ...files];

  // Status vor dem Versand setzen, damit ein zweiter Klick oder Tab nicht alle doppelt anschreibt.
  const { count } = await prisma.event.updateMany({
    where: { id: event.id, lifecycleStatus: needed },
    data: { lifecycleStatus: EventLifecycleStatus.SCHEDULES_SENT, infoMail: text },
  });
  if (count === 0) return fail("Die Infomail wird schon verschickt.", 409);

  const failed: { id: string; name: string }[] = [];
  for (const person of recipients) {
    try {
      await sendMail({
        to: person.email,
        subject: text.subject,
        html: renderInfoMail({
          event,
          text,
          person,
          colors: logo.colors,
          logo: logo.png && { ...logo, src: `cid:${LOGO_CID}` },
          documents: documents.map((d) => d.filename),
        }),
        attachments: [
          ...(logo.png ? [{ filename: "logo.png", content: logo.png, contentType: "image/png", cid: LOGO_CID }] : []),
          ...calendarFiles(event.name, person),
          ...documents,
        ],
      });
    } catch {
      failed.push({ id: person.id, name: person.fullName });
    }
  }

  if (failed.length === recipients.length && !onlyIds) {
    await prisma.event.update({ where: { id: event.id }, data: { lifecycleStatus: needed } });
    return fail("Keine E-Mail konnte verschickt werden. Bitte prüfe die SMTP-Einstellungen.", 502);
  }
  await logActivity({
    action: "event.info_mail",
    eventId: event.id,
    details: `An ${recipients.length - failed.length} von ${recipients.length} Personen`,
  });
  return NextResponse.json({ sent: recipients.length - failed.length, failed });
}
