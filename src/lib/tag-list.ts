import { prisma } from "@/lib/prisma";
import { nameKey, uniqueTags } from "@/lib/tags";

/** Alle vergebenen Tags von Personen und Stationen, alphabetisch. */
export async function listTags(): Promise<string[]> {
  const where = { tags: { isEmpty: false } };
  const [stations, profiles] = await Promise.all([
    prisma.station.findMany({ where, select: { tags: true }, orderBy: { createdAt: "asc" } }),
    prisma.volunteerProfile.findMany({ where, select: { tags: true }, orderBy: { volunteerId: "asc" } }),
  ]);
  return uniqueTags([...stations, ...profiles].flatMap((r) => r.tags)).sort((a, b) => a.localeCompare(b, "de"));
}

/** Übernimmt für schon vorhandene Tags die bisherige Schreibweise. */
export async function withKnownSpelling(tags: string[]): Promise<string[]> {
  if (tags.length === 0) return tags;
  const known = new Map((await listTags()).map((t) => [nameKey(t), t]));
  return tags.map((t) => known.get(nameKey(t)) ?? t);
}
