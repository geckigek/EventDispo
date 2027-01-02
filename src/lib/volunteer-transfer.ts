import type { Prisma } from "@prisma/client";
import { byName, joinName, userNameData, volunteerNameData } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { mergeWishes } from "@/lib/station-wishes";
import { stationKey, stationsByName } from "@/lib/stations";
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
  const [stations, known] = await Promise.all([
    stationsByName(profiles.flatMap((p) => [...(p.likes ?? []), ...(p.dislikes ?? [])])),
    listTags(),
  ]);
  const spelling = new Map(uniqueTags([...known, ...profiles.flatMap((p) => p.tags ?? [])]).map((t) => [nameKey(t), t]));
  const unknown = new Map<string, string>();
  const ids = (names: string[] | undefined) =>
    names?.flatMap((name) => {
      const id = stations.get(stationKey(name))?.id;
      if (!id) unknown.set(stationKey(name), name);
      return id ? [id] : [];
    });
  return {
    resolve: (p: YamlProfile) => ({
      age: p.age,
      tags: p.tags?.map((t) => spelling.get(nameKey(t)) ?? t),
      likes: ids(p.likes),
      dislikes: ids(p.dislikes),
    }),
    /** Namen, die im Stationskatalog fehlen; erst nach resolve() vollständig */
    unknownStations: () => Array.from(unknown.values()).sort((a, b) => a.localeCompare(b, "de")),
  };
}

export type ImportReport = {
  created: string[];
  updated: { name: string; fields: string[] }[];
  unchanged: number;
  problems: YamlProblem[];
  unknownStations: string[];
  /** Neu mit einem Benutzerkonto verknüpft */
  linked: number;
};

const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);

/** Gleicht den Pool mit den Einträgen ab, zugeordnet über die E-Mail. Ohne save wird nur berechnet, was sich ändert. */
export async function importVolunteers(
  people: YamlPerson[],
  problems: YamlProblem[],
  save: boolean,
): Promise<ImportReport> {
  const resolver = await createProfileResolver(people.flatMap((p) => p.profile ?? []));
  const report: ImportReport = { created: [], updated: [], unchanged: 0, problems, unknownStations: [], linked: 0 };

  await prisma.$transaction(
    async (tx) => {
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
  report.unknownStations = resolver.unknownStations();
  return report;
}
