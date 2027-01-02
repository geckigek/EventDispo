import { parseDocument, stringify } from "yaml";
import { z } from "zod";
import { AGE_LABELS } from "@/lib/age";
import { joinName, personNameShape } from "@/lib/person-name";
import { nameKey, TAG_MAX_LENGTH, tagsSchema } from "@/lib/tags";

const VERSION = 1;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ENTRIES = 5000;

/** Eine fehlende Angabe (undefined) bleibt beim Import unverändert, null und leere Listen löschen sie. */
export type YamlProfile = {
  age?: number | null;
  tags?: string[];
  /** Stationsnamen */
  likes?: string[];
  dislikes?: string[];
};
export type YamlPerson = {
  firstName?: string;
  lastName: string;
  email: string;
  phone?: string | null;
  profile?: YamlProfile;
};
export type YamlProblem = { entry: string; text: string };

/** Verständliche Meldung für die ganze Datei */
export class YamlFileError extends Error {}

const AGE_BY_KEY = new Map(
  Object.entries(AGE_LABELS).flatMap(([age, label]) => [
    [nameKey(label), Number(age)],
    [age, Number(age)],
  ]),
);

export function volunteersToYaml(people: (YamlPerson & { firstName: string; phone: string | null })[]): string {
  const data = {
    version: VERSION,
    helfer: people.map(({ firstName, lastName, email, phone, profile }) => ({
      vorname: firstName || null,
      nachname: lastName,
      email,
      telefon: phone,
      ...(profile && {
        profil: {
          alter: profile.age == null ? null : AGE_LABELS[profile.age],
          tags: profile.tags ?? [],
          gern: profile.likes ?? [],
          bitte_nicht: profile.dislikes ?? [],
        },
      }),
    })),
  };
  return `# Helfer aus EventDispo. Zugeordnet wird beim Import über die E-Mail-Adresse.
# Fehlt ein Feld, bleibt es beim Import unverändert. null oder [] löscht die Angabe.
# alter: ${Object.values(AGE_LABELS).join(", ")} oder null (nicht bekannt)
${stringify(data, { lineWidth: 0 })}`;
}

// Alle Werte werden als Text gelesen, sonst verlöre eine Telefonnummer ohne Anführungszeichen die führende Null.
const isEmpty = (v: unknown) => v === null || v === "" || v === "null" || v === "~";
const emptyToNull = (v: unknown) => (isEmpty(v) ? null : v);
const list = (name: string, max: number) =>
  z.preprocess(
    (v) => (isEmpty(v) ? [] : v),
    z
      .array(z.string().trim().min(1).max(max, `„${name}“: höchstens ${max} Zeichen je Angabe.`), `„${name}“ muss eine Liste sein.`)
      .max(500),
  );

const profileSchema = z.strictObject(
  {
    alter: z
      .preprocess(
        emptyToNull,
        z.string().nullable().transform((v, ctx) => {
          if (v === null) return null;
          const age = AGE_BY_KEY.get(nameKey(v));
          if (age !== undefined) return age;
          ctx.addIssue({
            code: "custom",
            message: `„alter“ muss ${Object.values(AGE_LABELS).join(", ")} oder null sein.`,
          });
          return z.NEVER;
        }),
      )
      .optional(),
    tags: list("tags", TAG_MAX_LENGTH).pipe(tagsSchema).optional(),
    gern: list("gern", 200).optional(),
    bitte_nicht: list("bitte_nicht", 200).optional(),
  },
  { error: (i) => (i.code === "invalid_type" ? "„profil“ muss aus Feldern wie „alter“ und „tags“ bestehen." : undefined) },
);

const personSchema = z.strictObject(
  {
    vorname: z.preprocess((v) => (isEmpty(v) ? "" : v), personNameShape.firstName).optional(),
    nachname: z.preprocess(emptyToNull, personNameShape.lastName),
    email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
    telefon: z.preprocess(emptyToNull, z.string().trim().max(50).nullable()).optional(),
    profil: z.preprocess(emptyToNull, profileSchema.nullable()).optional(),
  },
  { error: (i) => (i.code === "invalid_type" ? "Der Eintrag muss aus Feldern wie „nachname“ und „email“ bestehen." : undefined) },
);

const FIELD_ERRORS: Record<string, string> = {
  vorname: "Der Vorname ist ungültig oder zu lang.",
  nachname: "Der Nachname fehlt oder ist zu lang.",
  email: "Die E-Mail-Adresse fehlt oder ist ungültig.",
  telefon: "Die Telefonnummer ist ungültig oder zu lang.",
};

function describeIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === "unrecognized_keys") return `Unbekanntes Feld: ${issue.keys.map((k) => `„${k}“`).join(", ")}.`;
  const [field, sub] = issue.path;
  if (field === undefined || issue.message.includes("„")) return issue.message;
  return FIELD_ERRORS[String(field)] ?? `„${String(sub ?? field)}“ ist ungültig.`;
}

function readText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new YamlFileError("Die Datei ist nicht als UTF-8 gespeichert. Bitte speichere sie mit dieser Kodierung neu.");
  }
}

function readEntries(text: string): unknown[] {
  const doc = parseDocument(text, { schema: "failsafe", prettyErrors: true });
  if (doc.errors.length > 0) {
    const line = doc.errors[0].linePos?.[0].line;
    throw new YamlFileError(`Die Datei ist kein gültiges YAML${line ? ` (Fehler in Zeile ${line})` : ""}.`);
  }
  let data: unknown;
  try {
    data = doc.toJS({ maxAliasCount: 100 });
  } catch {
    throw new YamlFileError("Die Datei enthält zu viele oder ungültige Verweise.");
  }
  const root = z.object({ version: z.string().optional(), helfer: z.array(z.unknown()) }).safeParse(data);
  if (!root.success) throw new YamlFileError("In der Datei fehlt die Liste „helfer:“.");
  if (root.data.version !== undefined && root.data.version !== String(VERSION)) {
    throw new YamlFileError("Die Datei stammt aus einer neueren Version von EventDispo und kann nicht gelesen werden.");
  }
  if (root.data.helfer.length > MAX_ENTRIES) throw new YamlFileError(`Höchstens ${MAX_ENTRIES} Einträge je Datei.`);
  return root.data.helfer;
}

/** Liest eine Helferdatei. Fehlerhafte Einträge stehen in problems, die übrigen gelten trotzdem. */
export async function readVolunteerYaml(file: Blob): Promise<{ people: YamlPerson[]; problems: YamlProblem[] }> {
  if (file.size > MAX_BYTES) throw new YamlFileError("Die Datei ist größer als 2 MB.");
  const entries = readEntries(readText(new Uint8Array(await file.arrayBuffer())));

  const people: YamlPerson[] = [];
  const problems: YamlProblem[] = [];
  const emails = new Set<string>();
  entries.forEach((raw, i) => {
    const parsed = personSchema.safeParse(raw);
    if (!parsed.success) {
      const names = z.object({ vorname: z.string().catch(""), nachname: z.string().catch("") }).safeParse(raw);
      const name = names.success ? joinName({ firstName: names.data.vorname, lastName: names.data.nachname }) : "";
      const texts = new Set(parsed.error.issues.map(describeIssue));
      problems.push({ entry: `Eintrag ${i + 1}${name && ` (${name.slice(0, 100)})`}`, text: Array.from(texts).join(" ") });
      return;
    }
    const { vorname, nachname, email, telefon, profil } = parsed.data;
    const entry = `Eintrag ${i + 1} (${joinName({ firstName: vorname ?? "", lastName: nachname })})`;
    if (emails.has(email)) {
      problems.push({ entry, text: `Die E-Mail-Adresse ${email} kommt in der Datei mehrfach vor.` });
      return;
    }
    const both = profil?.gern?.find((s) => profil.bitte_nicht?.some((d) => nameKey(d) === nameKey(s)));
    if (both) {
      problems.push({ entry, text: `„${both}“ steht unter „gern“ und „bitte_nicht“.` });
      return;
    }
    emails.add(email);
    people.push({
      firstName: vorname,
      lastName: nachname,
      email,
      phone: telefon,
      profile: profil
        ? { age: profil.alter, tags: profil.tags, likes: profil.gern, dislikes: profil.bitte_nicht }
        : undefined,
    });
  });
  return { people, problems };
}
