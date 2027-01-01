import type { SlotDetails } from "@/lib/slot-context";

/**
 * E-Mail-Vorlage im Look der Website. Tabellen, Inline-Styles und bgcolor sind Absicht:
 * Outlook und viele Webmailer unterstützen weder Flexbox noch Tailwind-Klassen.
 * Farben entsprechen tailwind.config.ts.
 */
const C = {
  page: "#f7f5f2",
  surface: "#ffffff",
  border: "#e1ddd6",
  text: "#1c1b19",
  muted: "#6b665e",
  blue: "#0b5cff",
  blueLight: "#6d9dff",
  yellow: "#f9d71c",
};
const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";

/** sendMail() ersetzt diese Markierung durch das Vereinslogo, sofern eines eingebettet werden kann. */
export const EMAIL_LOGO_SLOT = "<!--email-logo-->";
export const EMAIL_LOGO_CID = "vereinslogo@eventdispo";

export function emailLogoHtml(): string {
  return `<img src="cid:${EMAIL_LOGO_CID}" alt="Vereinslogo" height="52" style="display:inline-block;height:52px;width:auto;max-width:160px;padding:4px;background:#ffffff;border:0;"/>`;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function emailButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;"><tr>
    <td bgcolor="${C.blue}" style="background:${C.blue};"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td>
  </tr></table>`;
}

/** Zurückhaltender Button für Nebenaktionen wie das Absagen. */
export function emailSecondaryButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr>
    <td style="border:1px solid ${C.muted};"><a href="${escapeHtml(url)}" style="display:inline-block;padding:11px 22px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${C.text};text-decoration:none;">${escapeHtml(label)}</a></td>
  </tr></table>`;
}

/** Kleiner Hinweistext. `html` muss bereits maskiert sein. */
export function emailNote(html: string): string {
  return `<p style="margin:16px 0 0;font-size:13px;line-height:20px;color:${C.muted};">${html}</p>`;
}

export function emailFallbackLink(url: string): string {
  const u = escapeHtml(url);
  return `Falls der Button nicht funktioniert:<br/><a href="${u}" style="color:${C.blue};word-break:break-all;">${u}</a>`;
}

/** Zwei Antwort-Buttons. Beide öffnen nur die Antwortseite, gespeichert wird erst dort per Klick. */
export function emailAnswerButtons(yesLabel: string, url: string): string {
  const u = escapeHtml(url);
  const base = `display:inline-block;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;text-decoration:none;`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;"><tr>
    <td bgcolor="${C.blue}" style="background:${C.blue};border:1px solid ${C.blue};"><a href="${u}" style="${base}padding:13px 24px;color:#ffffff;">${escapeHtml(yesLabel)}</a></td>
    <td width="12" style="font-size:0;">&nbsp;</td>
    <td style="border:1px solid ${C.muted};"><a href="${u}?antwort=nein" style="${base}padding:13px 24px;color:${C.text};">Leider nein</a></td>
  </tr></table>`;
}

/** Persönliche Einleitung für alle Mails, die um Mithilfe bitten. */
export function emailHelpRequest(volunteerName: string, eventName: string, question: string): string {
  return `<p>Hallo ${escapeHtml(volunteerName)},</p>
    <p>unser Event <strong>${escapeHtml(eventName)}</strong> steht wieder an und wir brauchen deine Hilfe!</p>
    <p>${escapeHtml(question)}</p>`;
}

export function emailThanks(): string {
  return `<p>Gib uns bitte in jedem Fall kurz Bescheid, auch wenn es diesmal nicht klappt. Dann können wir besser planen.</p>
    <p>Vielen Dank für deine Unterstützung!</p>`;
}

/** Kompakte Liste, wenn mehrere Schichten zur Wahl stehen. */
export function emailShiftList(shifts: SlotDetails[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;border:1px solid ${C.border};border-bottom:0;">${shifts
    .map(
      (s) =>
        `<tr><td bgcolor="${C.page}" style="background:${C.page};border-bottom:1px solid ${C.border};padding:12px 20px;font-size:15px;line-height:22px;color:${C.muted};"><strong style="font-weight:600;color:${C.text};">${s.date}, ${escapeHtml(s.time)}</strong><br/>${escapeHtml(s.area)} · ${escapeHtml(s.shift)}</td></tr>`,
    )
    .join("")}</table>`;
}

export function emailShiftCard(s: SlotDetails, hint?: string | null): string {
  const rows = [
    ["Datum", s.date],
    ["Uhrzeit", s.time],
    ["Bereich", s.area],
    ["Schicht", s.shift],
    ...(hint ? [["Hinweis", hint]] : []),
  ];
  const cell = "padding:5px 0;font-size:15px;line-height:22px;vertical-align:top;";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr>
    <td bgcolor="${C.page}" style="background:${C.page};border:1px solid ${C.border};padding:13px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows
        .map(
          ([k, v]) =>
            `<tr><td width="84" style="${cell}color:${C.muted};">${k}</td><td style="${cell}font-weight:600;color:${C.text};">${escapeHtml(v)}</td></tr>`,
        )
        .join("")}</table>
    </td>
  </tr></table>`;
}

/** Schichtbalken wie auf der Login-Seite. */
function shiftBars(): string {
  const bar = (width: number, color: string) =>
    `<td width="${width}%" height="10" bgcolor="${color}" style="background:${color};height:10px;font-size:0;line-height:0;">&nbsp;</td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${bar(24, C.yellow)}${bar(38, C.blueLight)}${bar(14, C.text)}${bar(24, C.yellow)}</tr></table>`;
}

/** `inner` ist HTML, `title` reiner Text (erscheint als Überschrift). */
export function layoutEmail(inner: string, title: string): string {
  const t = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light"/>
<title>${t}</title>
<style>
  p { margin: 0 0 16px; }
  a { color: ${C.blue}; }
  @media (max-width: 480px) { .pad { padding-left: 24px !important; padding-right: 24px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};"><tr><td align="center" style="padding:32px 12px;">
  <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT};text-align:left;">
    <tr><td class="pad" bgcolor="${C.blue}" style="background:${C.blue};padding:28px 40px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td height="60" style="font-family:${FONT};font-size:16px;font-weight:600;color:#ffffff;">EventDispo</td>
        <td align="right">${EMAIL_LOGO_SLOT}</td>
      </tr></table>
      <h1 style="margin:24px 0 0;font-family:${FONT};font-size:28px;line-height:34px;font-weight:600;color:#ffffff;">${t}</h1>
    </td></tr>
    <tr><td>${shiftBars()}</td></tr>
    <tr><td class="pad" bgcolor="${C.surface}" style="background:${C.surface};border:1px solid ${C.border};border-top:0;padding:32px 40px 36px;font-family:${FONT};font-size:16px;line-height:25px;color:${C.text};">
      ${inner}
    </td></tr>
    <tr><td class="pad" style="padding:20px 40px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.muted};">EventDispo · Vereinsdisposition</td></tr>
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}
