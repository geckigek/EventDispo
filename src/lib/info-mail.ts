import { AssignmentStatus } from "@prisma/client";
import { appBaseUrl } from "@/lib/app-url";
import { escapeHtml } from "@/lib/email-layout";
import { defaultInfoMail, infoMailSchema, type InfoMailText } from "@/lib/info-mail-text";
import type { MailColors } from "@/lib/mail-logo";
import { toPdfSafeText } from "@/lib/pdf-schedule";
import { byName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { shiftCalendarFile } from "@/lib/shift-calendar";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";

const FONT = "Arial,Helvetica,sans-serif";

/** Gespeicherte Texte der Veranstaltung, sonst Vorgaben mit Verein, Gruß und Fußzeile der letzten Infomail. */
export async function loadInfoMail(event: {
  id: string;
  name: string;
  description: string | null;
  createdById: string;
  infoMail: unknown;
}): Promise<InfoMailText> {
  const saved = infoMailSchema.safeParse(event.infoMail);
  if (saved.success) return saved.data;
  const others = await prisma.event.findMany({
    where: { createdById: event.createdById, id: { not: event.id } },
    orderBy: { startDate: "desc" },
    select: { infoMail: true },
  });
  const previous = others.map((o) => infoMailSchema.safeParse(o.infoMail)).find((p) => p.success);
  return defaultInfoMail(event, previous?.data ?? null);
}

/** Wer fest zugesagt hat, bekommt die Infomail; offene Anfragen stehen in `waiting`. */
export async function loadInfoMailPeople(eventId: string) {
  const people = await prisma.volunteer.findMany({
    where: {
      assignments: {
        some: {
          status: { notIn: [AssignmentStatus.DECLINED, AssignmentStatus.SUPERSEDED] },
          shiftSlot: { shift: { task: { area: { eventDay: { eventId } } } } },
        },
      },
    },
    orderBy: byName,
    select: {
      id: true,
      fullName: true,
      email: true,
      assignments: {
        where: {
          status: AssignmentStatus.CONFIRMED,
          shiftSlot: { shift: { task: { area: { eventDay: { eventId } } } } },
        },
        select: {
          shiftSlot: {
            include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
          },
        },
      },
    },
  });
  const all = people.map(({ assignments, ...p }) => ({
    ...p,
    slots: assignments.map((a) => a.shiftSlot).sort(compareSlotsByTime),
  }));
  return { recipients: all.filter((p) => p.slots.length > 0), waiting: all.filter((p) => p.slots.length === 0) };
}
export type InfoMailPerson = Awaited<ReturnType<typeof loadInfoMailPeople>>["recipients"][number];

const fileName = (s: string) =>
  toPdfSafeText(s)
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

/** Eine Kalenderdatei je zugesagter Schicht */
export function calendarFiles(event: { name: string; location: string | null }, person: InfoMailPerson) {
  const used = new Set<string>();
  return person.slots.map((slot) => {
    const { shift } = slot;
    const { task } = shift;
    const day = task.area.eventDay.date;
    const base = `Schicht-${day.toISOString().slice(0, 10)}-${shift.startTime.replace(":", "")}-${fileName(task.name).slice(0, 40)}`;
    let filename = `${base}.ics`;
    for (let i = 2; used.has(filename); i++) filename = `${base}-${i}.ics`;
    used.add(filename);
    const details = slotDetails(slot);
    return {
      filename,
      contentType: "text/calendar; charset=utf-8; method=PUBLISH",
      content: Buffer.from(
        shiftCalendarFile({
          uid: `${slot.id}-${person.id}`,
          title: `${event.name}: ${task.name}`,
          // Der Bereich steht in der Beschreibung, damit Kalender den Ort auf der Karte finden.
          location: event.location ?? task.area.name,
          description: [`${details.area}, ${details.shift}`, `Uhrzeit: ${details.time}`, task.subtitle?.trim()]
            .filter(Boolean)
            .join("\n"),
          day,
          startTime: shift.startTime,
          endTime: shift.endTime,
        }),
      ),
    };
  });
}

/** Einfacher Text zu HTML: Leerzeile = Absatz, „- “ = Aufzählung, **fett**, Links werden anklickbar. */
export function textToHtml(text: string, linkColor: string): string {
  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(
        /https?:\/\/(?:(?!&quot;|&lt;|&gt;)[^\s<*])*(?:(?!&quot;|&lt;|&gt;)[^\s<*.,;:!?)])/g,
        (url) => `<a href="${url}" style="color:${linkColor};word-break:break-all;">${url}</a>`,
      );
  const html: string[] = [];
  let lines: string[] = [];
  let items: string[] = [];
  const flush = () => {
    if (lines.length) html.push(`<p style="margin:0 0 16px;">${lines.join("<br/>")}</p>`);
    if (items.length) html.push(`<ul style="margin:0 0 16px;padding-left:22px;">${items.join("")}</ul>`);
    lines = [];
    items = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const item = /^[-•]\s+(.*)$/.exec(line);
    if (!line || (item ? lines.length : items.length)) flush();
    if (item) items.push(`<li style="margin:0 0 8px;">${inline(item[1])}</li>`);
    else if (line) lines.push(inline(line));
  }
  flush();
  return html.join("");
}

/** Infomail für eine Person, im Stil des Vereins. logoSrc ist eine cid:- oder data:-Adresse. */
export function renderInfoMail({
  event,
  text,
  person,
  colors,
  logo,
  documents,
}: {
  event: { name: string; location: string | null; schedulePublishedAt: Date | null; scheduleShareToken: string | null };
  text: InfoMailText;
  person: InfoMailPerson;
  colors: MailColors;
  logo: { src: string; width: number; height: number } | null;
  /** Dateinamen der PDF-Anhänge */
  documents: string[];
}): string {
  const { primary, secondary, accent } = colors;
  const heading = (s: string) =>
    `<h2 style="margin:28px 0 12px;font-family:${FONT};font-size:19px;line-height:25px;color:${accent};">${s}</h2>`;
  const stripe = (color: string, height: number) =>
    `<tr><td height="${height}" bgcolor="${color}" style="background:${color};height:${height}px;font-size:0;line-height:0;">&nbsp;</td></tr>`;
  const many = person.slots.length > 1;

  const shifts = person.slots
    .map((slot) => {
      const d = slotDetails(slot);
      const hint = slot.shift.task.subtitle?.trim();
      return `<tr>
        <td width="6" bgcolor="${primary}" style="background:${primary};font-size:0;">&nbsp;</td>
        <td bgcolor="#f6f6f6" style="background:#f6f6f6;padding:12px 16px;font-family:${FONT};font-size:15px;line-height:22px;color:#222222;"><strong>${d.date}, ${escapeHtml(d.time)}</strong><br/>${escapeHtml(d.area)} · ${escapeHtml(d.shift)}${hint ? `<br/><span style="color:#555555;">${escapeHtml(hint)}</span>` : ""}</td>
      </tr><tr><td colspan="2" height="8" style="height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>`;
    })
    .join("");

  const planUrl =
    event.schedulePublishedAt && event.scheduleShareToken
      ? `${appBaseUrl()}/p/schichtplan/${encodeURIComponent(event.scheduleShareToken)}`
      : null;

  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light"/>
<title>${escapeHtml(text.subject)}</title>
<style>@media (max-width: 480px) { .pad { padding-left: 18px !important; padding-right: 18px !important; } .title { font-size: 19px !important; line-height: 25px !important; } }</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"><tr><td align="center" style="padding:20px 8px;">
  <!--[if mso]><table role="presentation" width="720" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:720px;text-align:left;">
    <tr><td class="pad" style="padding:0 28px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        ${logo ? `<td width="${logo.width}" style="padding-right:20px;"><img src="${logo.src}" alt="Logo" width="${logo.width}" height="${logo.height}" style="display:block;border:0;"/></td>` : ""}
        <td class="title" style="font-family:${FONT};font-size:23px;line-height:30px;font-weight:bold;color:#111111;">${text.organization ? `${escapeHtml(text.organization)}<br/>` : ""}<span style="color:${accent};">${escapeHtml(event.name)}</span></td>
      </tr></table>
    </td></tr>
    <tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stripe(primary, 5)}${stripe(secondary, 5)}</table></td></tr>
    <tr><td class="pad" style="padding:28px;font-family:${FONT};font-size:16px;line-height:24px;color:#222222;">
      <h1 style="margin:0 0 16px;font-family:${FONT};font-size:21px;line-height:28px;color:#111111;">Hallo ${escapeHtml(person.fullName)},</h1>
      ${textToHtml(text.intro, accent)}
      ${heading(many ? "Deine Schichten" : "Deine Schicht")}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${shifts}</table>
      ${event.location ? `<p style="margin:8px 0 16px;"><strong>Ort:</strong> ${escapeHtml(event.location)}</p>` : ""}
      <p style="margin:8px 0 16px;font-size:14px;line-height:21px;color:#555555;">${
        many
          ? "Im Anhang findest du zu jeder Schicht eine Kalenderdatei (.ics). Öffne sie, um die Schicht in deinen Kalender zu übernehmen."
          : "Im Anhang findest du eine Kalenderdatei (.ics). Öffne sie, um die Schicht in deinen Kalender zu übernehmen."
      }</p>
      ${
        planUrl
          ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;"><tr><td bgcolor="${accent}" style="background:${accent};"><a href="${escapeHtml(planUrl)}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;">Schichtplan ansehen</a></td></tr></table>`
          : ""
      }
      ${text.info ? heading("Infos zur Veranstaltung") + textToHtml(text.info, accent) : ""}
      ${documents.length ? `<p style="margin:0 0 16px;"><strong>Außerdem im Anhang:</strong> ${documents.map(escapeHtml).join(", ")}</p>` : ""}
      ${text.closing || text.organization ? `<div style="margin-top:24px;">${textToHtml(text.closing, accent)}${text.organization ? `<p style="margin:0;">${escapeHtml(text.organization)}</p>` : ""}</div>` : ""}
      ${text.footer ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid #999999;font-size:14px;line-height:21px;">${textToHtml(text.footer, accent)}</div>` : ""}
    </td></tr>
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}
