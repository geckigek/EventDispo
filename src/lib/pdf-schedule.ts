import { AssignmentStatus } from "@prisma/client";
import PDFDocument from "pdfkit";
import { shiftDisplayLabel, shiftTimeRange } from "@/lib/shift-display";

/** Helvetica (Standard) in PDFKit nur WinAnsi — Umlaute/Sonderzeichen werfen sonst oft einen Fehler. */
export function toPdfSafeText(input: string): string {
  let s = input.normalize("NFC");
  const map: Record<string, string> = {
    ä: "ae",
    ö: "oe",
    ü: "ue",
    Ä: "Ae",
    Ö: "Oe",
    Ü: "Ue",
    ß: "ss",
    "\u2013": "-",
    "\u2014": "-",
    "„": '"',
    "“": '"',
    "‚": "'",
    "’": "'",
    "·": " | ",
  };
  for (const [k, v] of Object.entries(map)) {
    if (s.includes(k)) s = s.split(k).join(v);
  }
  return s.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
}

/** Prisma-ähnliche Struktur für Dispositions-PDF (ein Tag, optional gefiltert nach Bereich). */
export type DispositionDayForPdf = {
  areas: Array<{
    id: string;
    name: string;
    tasks: Array<{
      name: string;
      subtitle: string | null;
      shifts: Array<{
        label: string;
        startTime: string;
        endTime: string | null;
        slots: Array<{
          isClosed: boolean;
          /** Belegt, aber für Helfer ohne Namen (siehe schedule-privacy.ts) */
          taken?: boolean;
          assignment: {
            status: AssignmentStatus;
            volunteer: { fullName: string } | null;
            note: string | null;
          } | null;
        }>;
      }>;
    }>;
  }>;
};

type PdfSlot = DispositionDayForPdf["areas"][0]["tasks"][0]["shifts"][0]["slots"][0];

/** Eingetragen, aber noch nicht fest zugesagt */
function isUnconfirmed({ isClosed, assignment }: PdfSlot): boolean {
  return !isClosed && !!assignment?.volunteer && assignment.status !== AssignmentStatus.CONFIRMED;
}

type SlotDrawState = { closed: boolean; highlight: boolean; text: string };

function shiftHeaderLine(shift: { label: string; startTime: string; endTime: string | null }): string {
  const label = shiftDisplayLabel(shift.label);
  const time = shiftTimeRange(shift);
  return toPdfSafeText(label ? `${time}  (${label})` : time);
}

function slotDrawState(slot: PdfSlot): SlotDrawState {
  // Geschlossen = nicht benötigt: gelb wie im Papierplan + Kreuz. Offen & frei = weiß, ohne Kreuz.
  // Gelb mit Name = noch nicht zugesagt.
  if (slot.isClosed) return { closed: true, highlight: true, text: "" };
  if (slot.taken) return { closed: false, highlight: false, text: "Belegt" };
  const vol = slot.assignment?.volunteer;
  const name = vol?.fullName?.trim() || null;
  const note = slot.assignment?.note?.trim() || null;
  let text = name ? toPdfSafeText(name) : "";
  if (name && note) text += ` (${toPdfSafeText(note)})`;
  return { closed: false, highlight: isUnconfirmed(slot), text };
}

function drawSlotCell(
  doc: InstanceType<typeof PDFDocument>,
  x: number,
  y: number,
  w: number,
  h: number,
  st: SlotDrawState,
) {
  doc.save();
  doc.fillColor(st.highlight ? "#fef08a" : "#ffffff").rect(x, y, w, h).fill();
  doc.restore();
  doc.strokeColor("#1f2937").lineWidth(0.75).rect(x, y, w, h).stroke();
  if (st.closed) {
    const pad = 4;
    doc.save();
    doc.strokeColor("#111111").lineWidth(1.45).lineCap("round").lineJoin("round");
    doc.moveTo(x + pad, y + pad).lineTo(x + w - pad, y + h - pad).stroke();
    doc.moveTo(x + w - pad, y + pad).lineTo(x + pad, y + h - pad).stroke();
    doc.restore();
  } else if (st.text) {
    doc.font("Helvetica").fillColor("#111").fontSize(7.5);
    const innerW = w - 4;
    const hStr = doc.heightOfString(st.text, { width: innerW, lineGap: 0.5 });
    const ty = y + Math.max(2, (h - Math.min(hStr, h - 4)) / 2);
    doc.text(st.text, x + 2, ty, { width: innerW, align: "center", lineGap: 0.5 });
  }
}

function drawLabelCell(
  doc: InstanceType<typeof PDFDocument>,
  x: number,
  y: number,
  w: number,
  h: number,
  fillHex: string,
  text: string,
  opts?: { bold?: boolean; fontSize?: number },
) {
  doc.save();
  doc.fillColor(fillHex).rect(x, y, w, h).fill();
  doc.restore();
  doc.strokeColor("#1f2937").lineWidth(0.75).rect(x, y, w, h).stroke();
  const fs = opts?.fontSize ?? 8;
  if (opts?.bold) doc.font("Helvetica-Bold");
  else doc.font("Helvetica");
  doc.fillColor("#111").fontSize(fs);
  const innerW = w - 4;
  const hStr = doc.heightOfString(text, { width: innerW, align: "center", lineGap: 0.5 });
  const ty = y + Math.max(2, (h - hStr) / 2);
  doc.text(text, x + 2, ty, { width: innerW, align: "center", lineGap: 0.5 });
  doc.font("Helvetica");
}

function pinkBannerHeight(doc: InstanceType<typeof PDFDocument>, width: number, text: string): number {
  const safe = toPdfSafeText(text);
  doc.font("Helvetica").fontSize(8);
  return Math.max(22, doc.heightOfString(safe, { width: width - 12, lineGap: 1 }) + 10);
}

function drawPinkBanner(
  doc: InstanceType<typeof PDFDocument>,
  x: number,
  y: number,
  width: number,
  text: string,
): number {
  const safe = toPdfSafeText(text);
  doc.font("Helvetica").fontSize(8);
  const h = pinkBannerHeight(doc, width, text);
  doc.save();
  doc.fillColor("#fbcfe8").rect(x, y, width, h).fill();
  doc.restore();
  doc.strokeColor("#9d174d").lineWidth(0.6).rect(x, y, width, h).stroke();
  doc.fillColor("#831843").fontSize(8).text(safe, x + 6, y + 5, { width: width - 12, lineGap: 1 });
  return h;
}

function taskSlotRowCount(task: DispositionDayForPdf["areas"][0]["tasks"][0], numShifts: number): number {
  return Math.max(
    1,
    ...Array.from({ length: numShifts }, (_, i) => task.shifts[i]?.slots.length ?? 0),
  );
}

const AREA_HEADER_H = 22;
const SHIFT_HEADER_H = 18;
const SLOT_ROW_H = 22;

/**
 * Zeichnet die Bereichstabelle. Jede Station hat eine eigene Zeile mit den Uhrzeiten ihrer Schichten.
 * Nach einem Seitenumbruch wird der Bereichsname wiederholt.
 * Rückgabe: Y-Position unterhalb der Tabelle auf der **letzten** beteiligten Seite.
 */
function drawAreaGrid(
  doc: InstanceType<typeof PDFDocument>,
  area: DispositionDayForPdf["areas"][0],
  x: number,
  y: number,
  tableWidth: number,
  pageMargin: number,
): number {
  const tasks = area.tasks;
  if (tasks.length === 0) return y;

  const numShifts = Math.max(1, ...tasks.map((t) => t.shifts.length));
  const col0w = Math.min(118, Math.max(88, tableWidth * 0.14));
  const shiftW = (tableWidth - col0w) / numShifts;
  const bottomY = doc.page.height - pageMargin;
  const blockHeight = (task: (typeof tasks)[0]) => SHIFT_HEADER_H + taskSlotRowCount(task, numShifts) * SLOT_ROW_H;

  const drawAreaHeader = (atY: number) =>
    drawLabelCell(doc, x, atY, tableWidth, AREA_HEADER_H, "#d1d5db", toPdfSafeText(area.name), {
      bold: true,
      fontSize: 9,
    });

  const drawTaskBlock = (task: (typeof tasks)[0], atY: number) => {
    const maxRows = taskSlotRowCount(task, numShifts);
    drawLabelCell(doc, x, atY, col0w, blockHeight(task), "#e5e7eb", toPdfSafeText(task.name), {
      bold: true,
      fontSize: 9,
    });
    for (let c = 0; c < numShifts; c++) {
      const shift = task.shifts[c];
      const sx = x + col0w + c * shiftW;
      if (!shift) {
        drawLabelCell(doc, sx, atY, shiftW, blockHeight(task), "#f3f4f6", "");
        continue;
      }
      drawLabelCell(doc, sx, atY, shiftW, SHIFT_HEADER_H, "#e5e7eb", shiftHeaderLine(shift), {
        bold: true,
        fontSize: 8,
      });
      for (let r = 0; r < maxRows; r++) {
        const sy = atY + SHIFT_HEADER_H + r * SLOT_ROW_H;
        const slot = shift.slots[r];
        if (slot) drawSlotCell(doc, sx, sy, shiftW, SLOT_ROW_H, slotDrawState(slot));
        else drawLabelCell(doc, sx, sy, shiftW, SLOT_ROW_H, "#f3f4f6", "");
      }
    }
  };

  let cy = y;
  if (cy + AREA_HEADER_H + blockHeight(tasks[0]) > bottomY && cy > pageMargin + 2) {
    doc.addPage();
    cy = pageMargin;
  }
  drawAreaHeader(cy);
  cy += AREA_HEADER_H;

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    // Die erste Station steht immer direkt unter dem Bereichsnamen.
    if (i > 0 && cy + blockHeight(task) > bottomY) {
      doc.addPage();
      cy = pageMargin;
      drawAreaHeader(cy);
      cy += AREA_HEADER_H;
    }
    // Zu hohe Blöcke werden trotzdem einmal gezeichnet (extrem viele Plätze pro Station).
    drawTaskBlock(task, cy);
    cy += blockHeight(task);
  }

  return cy;
}

function bannerNotesForArea(area: DispositionDayForPdf["areas"][0]): string | null {
  const parts = area.tasks
    .filter((t) => t.subtitle?.trim())
    .map((t) => `${toPdfSafeText(t.name)}: ${toPdfSafeText(t.subtitle!.trim())}`);
  if (parts.length === 0) return null;
  return parts.join("   |   ");
}

/**
 * Schichtplan-PDF als Raster (Stationsspalte + Schicht-Spalten), Querformat — analog klassischer Dispo-Tabelle.
 */
export function buildDispositionGridPdfBuffer(options: {
  title: string;
  subtitle?: string;
  day: DispositionDayForPdf;
  areaIdFilter?: string | null;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c as Buffer));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const margin = 36;
    const contentW = pageW - 2 * margin;
    let y = margin;

    doc.fillColor("#0096D6").font("Helvetica-Bold").fontSize(16);
    doc.text(toPdfSafeText(options.title), margin, y, { width: contentW, align: "center" });
    y += doc.currentLineHeight() + 6;

    if (options.subtitle) {
      doc.fillColor("#374151").font("Helvetica").fontSize(10);
      doc.text(toPdfSafeText(options.subtitle), margin, y, { width: contentW, align: "center" });
      y += doc.currentLineHeight() + 10;
    } else {
      y += 8;
    }

    const areas =
      options.areaIdFilter != null && options.areaIdFilter !== ""
        ? options.day.areas.filter((a) => a.id === options.areaIdFilter)
        : options.day.areas;

    const slots = areas.flatMap((a) => a.tasks.flatMap((t) => t.shifts.flatMap((s) => s.slots)));
    const legend = [
      ...(slots.some(isUnconfirmed) ? ["Gelb mit Name: noch nicht zugesagt"] : []),
      ...(slots.some((s) => s.isClosed) ? ["Gelb mit Kreuz: Platz wird nicht benötigt"] : []),
    ];
    if (legend.length > 0) {
      doc.fillColor("#374151").font("Helvetica").fontSize(8);
      doc.text(toPdfSafeText(legend.join("   |   ")), margin, y, { width: contentW, align: "center" });
      y += doc.currentLineHeight() + 8;
    }

    for (const area of areas) {
      const banner = bannerNotesForArea(area);
      const showAreaHeading = areas.length > 1;
      const headingH = showAreaHeading ? 18 : 0;
      const bannerBlock = banner ? pinkBannerHeight(doc, contentW, banner) + 8 : 0;
      const minTable = AREA_HEADER_H + SHIFT_HEADER_H + SLOT_ROW_H;

      if (
        y + bannerBlock + headingH + minTable > pageH - margin &&
        y > margin + 55
      ) {
        doc.addPage();
        y = margin;
        doc.fillColor("#64748b").font("Helvetica").fontSize(9);
        doc.text(toPdfSafeText("(Fortsetzung)"), margin, y, { width: contentW, align: "center" });
        y += 16;
      }

      if (banner) {
        y += drawPinkBanner(doc, margin, y, contentW, banner) + 8;
      }

      if (showAreaHeading) {
        doc.fillColor("#111").font("Helvetica-Bold").fontSize(11);
        doc.text(toPdfSafeText(`Bereich: ${area.name}`), margin, y);
        y += headingH;
      }

      const endY = drawAreaGrid(doc, area, margin, y, contentW, margin);
      y = endY + 20;
    }

    doc.end();
  });
}
