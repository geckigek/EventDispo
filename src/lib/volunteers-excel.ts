import * as XLSX from "xlsx";
import { z } from "zod";
import { personNameShape, splitName } from "@/lib/person-name";

export const volunteerRowSchema = z.object({
  ...personNameShape,
  /** Vor- und Nachname wurden aus einer gemeinsamen Spalte geraten */
  nameIsSplit: z.boolean(),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
});

export type VolunteerRow = z.infer<typeof volunteerRowSchema>;

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase();
}

export function pickVolunteerRow(row: Record<string, unknown>): VolunteerRow | null {
  const keys = Object.keys(row);
  const map: Record<string, string> = {};
  for (const k of keys) {
    map[normalizeHeader(k)] = String(row[k] ?? "").trim();
  }

  const firstName = map["vorname"] || map["firstname"] || map["first name"] || "";
  // Neben einer Spalte „Vorname“ ist „Name“ der Nachname.
  const separate = "vorname" in map || "firstname" in map || "first name" in map;
  const lastName =
    map["nachname"] ||
    map["familienname"] ||
    map["lastname"] ||
    map["last name"] ||
    (separate ? map["name"] : "") ||
    "";
  const combined =
    map["name"] ||
    map["vorname nachname"] ||
    map["vollständiger name"] ||
    map["fullname"] ||
    map["helfer"] ||
    "";
  const name = lastName ? { firstName, lastName } : separate ? null : combined ? splitName(combined) : null;
  const email = map["email"] || map["e-mail"] || map["mail"] || "";
  const phone = map["telefon"] || map["phone"] || map["tel"] || map["handy"] || "";

  if (!name || !email) return null;
  return { ...name, nameIsSplit: !lastName, email: email.toLowerCase(), phone: phone || null };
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
