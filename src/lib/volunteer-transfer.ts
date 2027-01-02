import type { Prisma } from "@prisma/client";
import { byName, joinName, userNameData, volunteerNameData } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { mergeWishes } from "@/lib/station-wishes";
import { newStationData, stationKey, stationsByName } from "@/lib/stations";
import { listTags } from "@/lib/tag-list";
import { nameKey, uniqueTags } from "@/lib/tags";
import { autoLinkByEmail } from "@/lib/volunteer-link";
import { volunteersToYaml, type YamlPerson, type YamlProblem, type YamlProfile } from "@/lib/volunteer-yaml";

const personSelect = {
  id: true,
  userId: true,
  firstName: true,
  lastName: true,
  fullName: true,
  email: true,
  phone: true,
  profile: { select: { age: true, tags: true } },
  stationWishes: { select: { likes: true, station: { select: { id: true, name: true } } } },
} satisfies Prisma.VolunteerSelect;

/** ids fehlt = ganzer Pool */
export async function exportVolunteers(ids: string[] | undefined, withProfile: boolean) {
  const rows = await prisma.volunteer.findMany({
    where: ids && { id: { in: ids } },
    orderBy: byName,
    select: personSelect,
  });
  const people = rows.map((v) => {
    const wishes = (likes: boolean) =>
      v.stationWishes
        .filter((w) => w.likes === likes)
        .map((w) => w.station.name)
        .sort((a, b) => a.localeCompare(b, "de"));
    return {
      firstName: v.firstName,
      lastName: v.lastName,
      email: v.email,
      phone: v.phone,
      ...(withProfile && {
        profile: {
          age: v.profile?.age ?? null,
          tags: v.profile?.tags ?? [],
          likes: wishes(true),
          dislikes: wishes(false),
        },
      }),
    };
  });
  return { yaml: volunteersToYaml(people), count: people.length };
}

/** Ersetzt Stationsnamen durch IDs und übernimmt die bisherige Schreibweise der Tags. */
export async function createProfileResolver(profiles: YamlProfile[]) {
  const names = profiles.flatMap((p) => [...(p.likes ?? []), ...(p.dislikes ?? [])]);
  const [stations, known] = await Promise.all([stationsByName(names), listTags()]);
  const spelling = new Map(uniqueTags([...known, ...profiles.flatMap((p) => p.tags ?? [])]).map((t) => [nameKey(t), t]));
  const stationIds = new Map(Array.from(stations, ([key, s]) => [key, s.id]));
  const missing = new Map<string, string>();
  for (const name of names) {
    const key = stationKey(name);
    if (!stationIds.has(key) && !missing.has(key)) missing.set(key, name);
  }
  const ids = (list: string[] | undefined) => list?.flatMap((name) => stationIds.get(stationKey(name)) ?? []);
  return {
    resolve: (p: YamlProfile) => ({
      age: p.age,
      tags: p.tags?.map((t) => spelling.get(nameKey(t)) ?? t),
      likes: ids(p.likes),
      dislikes: ids(p.dislikes),
    }),
    /** Namen, die im Stationskatalog fehlen */
    unknownStations: Array.from(missing.values()).sort((a, b) => a.localeCompare(b, "de")),
    addStation: (name: string, id: string) => void stationIds.set(stationKey(name), id),
  };
}

export type ImportReport = {
  created: string[];
  updated: { name: string; fields: string[] }[];
  unchanged: number;
  problems: YamlProblem[];
  /** Fehlen im Stationskatalog, auch wenn sie mit angelegt werden */
  unknownStations: string[];
  createdStations: string[];
  /** Neu mit einem Benutzerkonto verknüpft */
  linked: number;
};

const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);

/**
 * Gleicht den Pool mit den Einträgen ab, zugeordnet über die E-Mail. Ohne save wird nur berechnet, was sich ändert.
 * newStations sind die fehlenden Stationen, die mit in den Katalog kommen. Wünsche zu den übrigen entfallen.
 */
export async function importVolunteers(
  people: YamlPerson[],
  problems: YamlProblem[],
  { save, newStations }: { save: boolean; newStations: string[] | "all" },
): Promise<ImportReport> {
  const resolver = await createProfileResolver(people.flatMap((p) => p.profile ?? []));
  const { unknownStations } = resolver;
  const wanted = newStations === "all" ? null : new Set(newStations.map(stationKey));
  const createdStations = unknownStations.filter((name) => !wanted || wanted.has(stationKey(name)));
  const report: ImportReport = { created: [], updated: [], unchanged: 0, problems, unknownStations, createdStations, linked: 0 };

  await prisma.$transaction(
    async (tx) => {
      for (const name of createdStations) {
        // In der Vorschau steht der Name für die ID, die es noch nicht gibt.
        const station = save
          ? await tx.station.create({ data: newStationData(name, null), select: { id: true } })
          : { id: `neu:${stationKey(name)}` };
        resolver.addStation(name, station.id);
      }

      const rows = await tx.volunteer.findMany({
        where: { email: { in: people.map((p) => p.email) } },
        select: personSelect,
      });
      const existing = new Map(rows.map((r) => [r.email, r]));

      for (const p of people) {
        const old = existing.get(p.email);
        const name = { firstName: p.firstName ?? old?.firstName ?? "", lastName: p.lastName };
        const phone = p.phone === undefined ? (old?.phone ?? null) : p.phone;

        const profile = p.profile && resolver.resolve(p.profile);
        const oldTags = old?.profile?.tags ?? [];
        const oldAge = old?.profile?.age ?? null;
        const oldWishes = new Map(old?.stationWishes.map((w) => [w.station.id, w.likes]));
        const age = profile?.age === undefined ? oldAge : profile.age;
        const tags = profile?.tags ?? oldTags;
        const wishes = mergeWishes(oldWishes, profile?.likes, profile?.dislikes);

        const nameChanged = !old || name.firstName !== old.firstName || name.lastName !== old.lastName;
        const phoneChanged = !old || phone !== old.phone;
        const ageChanged = age !== oldAge;
        const tagsChanged = !sameTags(tags, oldTags);
        const wishesChanged =
          wishes.size !== oldWishes.size || Array.from(wishes).some(([id, likes]) => oldWishes.get(id) !== likes);

        const fields = [
          nameChanged && "Name",
          phoneChanged && "Telefon",
          ageChanged && "Alter",
          tagsChanged && "Tags",
          wishesChanged && "Stationen",
        ].filter((f) => f !== false);
        if (!old) report.created.push(joinName(name));
        else if (fields.length > 0) report.updated.push({ name: joinName(name), fields });
        else report.unchanged += 1;
        if (!save || fields.length === 0) continue;

        const volunteerId = old
          ? old.id
          : (await tx.volunteer.create({ data: { ...volunteerNameData(name), email: p.email, phone }, select: { id: true } })).id;
        if (old && (nameChanged || phoneChanged)) {
          await tx.volunteer.update({ where: { id: old.id }, data: { ...volunteerNameData(name), phone } });
          if (old.userId) await tx.user.update({ where: { id: old.userId }, data: { ...userNameData(name), phone } });
        }
        if (ageChanged || tagsChanged) {
          await tx.volunteerProfile.upsert({
            where: { volunteerId },
            create: { volunteerId, age, tags },
            update: { age, tags },
          });
        }
        if (wishesChanged) {
          await tx.volunteerStationWish.deleteMany({ where: { volunteerId } });
          await tx.volunteerStationWish.createMany({
            data: Array.from(wishes, ([stationId, likes]) => ({ volunteerId, stationId, likes })),
          });
        }
        // Bestehende Einträge nicht neu verknüpfen, sonst käme eine von Admins gelöste Verknüpfung zurück.
        if (!old && (await autoLinkByEmail(tx, p.email))) report.linked += 1;
      }
    },
    { timeout: 60_000 },
  );
  return report;
}
