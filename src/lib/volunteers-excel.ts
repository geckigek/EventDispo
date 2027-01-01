import * as XLSX from "xlsx";
import { z } from "zod";

export const volunteerRowSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
});

export type VolunteerRow = z.infer<typeof volunteerRowSchema>;

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase();
}

export function pickVolunteerRow(row: Record<string, unknown>): {
  name: string;
  email: string;
  phone?: string | null;
} | null {
  const keys = Object.keys(row);
  const map: Record<string, string> = {};
  for (const k of keys) {
    map[normalizeHeader(k)] = String(row[k] ?? "").trim();
  }

  const name =
    map["name"] ||
    map["vorname nachname"] ||
    map["vollständiger name"] ||
    map["fullname"] ||
    map["helfer"] ||
    "";
  const email = map["email"] || map["e-mail"] || map["mail"] || "";
  const phone = map["telefon"] || map["phone"] || map["tel"] || map["handy"] || "";

  if (!name || !email) return null;
  return { name, email: email.toLowerCase(), phone: phone || null };
}

export function parseVolunteerExcel(buf: Buffer): {
  rows: VolunteerRow[];
  skippedRows: number[];
} {
  const workbook = XLSX.read(buf, { type: "buffer" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) {
    throw new Error("empty");
  }

  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const rows: VolunteerRow[] = [];
  const skippedRows: number[] = [];

  json.forEach((row, idx) => {
    const picked = pickVolunteerRow(row);
    if (!picked) {
      skippedRows.push(idx + 2);
      return;
    }
    const v = volunteerRowSchema.safeParse(picked);
    if (v.success) rows.push(v.data);
    else skippedRows.push(idx + 2);
  });

  return { rows, skippedRows };
}
