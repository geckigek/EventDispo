import { z } from "zod";

export type PersonName = { firstName: string; lastName: string };

const clean = z.string().transform((s) => s.trim().replace(/\s+/g, " "));

/** Der Vorname darf fehlen, zum Beispiel bei Gruppen oder Funktionskonten. */
export const personNameShape = {
  firstName: clean.pipe(z.string().max(100)),
  lastName: clean.pipe(z.string().min(1).max(100)),
};

export function joinName({ firstName, lastName }: PersonName): string {
  return `${firstName} ${lastName}`.trim();
}

/** Für alphabetische Listen: „Muster, Erika“ */
export function listName({ firstName, lastName }: PersonName): string {
  return firstName ? `${lastName}, ${firstName}` : lastName;
}

/** Der zusammengesetzte Name steht mit in der Datenbank und wird nur hier gebildet. */
export function volunteerNameData({ firstName, lastName }: PersonName) {
  return { firstName, lastName, fullName: joinName({ firstName, lastName }) };
}
export function userNameData({ firstName, lastName }: PersonName) {
  return { firstName, lastName, name: joinName({ firstName, lastName }) };
}

export const byName = [{ lastName: "asc" }, { firstName: "asc" }] satisfies Record<string, "asc">[];

const LAST_NAME = /(?:^| )((?:(?:von|vom|van|zu|zum|zur|der|den|de|del|della|di|da|dos|la|le|ten|ter) )*[^ ]+)$/;

/** Teilt einen Namen aus einem einzigen Feld: letztes Wort = Nachname, samt Zusätzen wie „von“. */
export function splitName(name: string): PersonName {
  const full = name.trim().replace(/\s+/g, " ");
  const lastName = full.match(LAST_NAME)?.[1] ?? "";
  return { firstName: full.slice(0, full.length - lastName.length).trim(), lastName };
}
