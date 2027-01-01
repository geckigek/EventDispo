import { z } from "zod";

/** Groß-/Kleinschreibung und zusätzliche Leerzeichen spielen beim Vergleich keine Rolle. */
export function nameKey(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export const TAG_MAX_LENGTH = 40;

/** Entfernt Leeres und Doppeltes; die erste Schreibweise bleibt. */
export function uniqueTags(tags: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const tag of tags) {
    const key = nameKey(tag);
    if (key && !byKey.has(key)) byKey.set(key, tag.trim().replace(/\s+/g, " "));
  }
  return Array.from(byKey.values());
}

export const tagsSchema = z.array(z.string().trim().min(1).max(TAG_MAX_LENGTH)).max(30).transform(uniqueTags);

/** Kommt der Tag als ganzes Wort im Namen vor? „Ofen“ passt zu „Ofen 2“, nicht zu „Ofenkartoffel“. */
export function nameContainsTag(name: string, tag: string): boolean {
  const words = (s: string) => ` ${nameKey(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return words(tag).trim() !== "" && words(name).includes(words(tag));
}
