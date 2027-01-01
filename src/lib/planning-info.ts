import { byName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { loadPastShifts } from "@/lib/station-history";
import { stationKey } from "@/lib/stations";
import { nameContainsTag, nameKey, uniqueTags } from "@/lib/tags";

export type PlanningStation = { id: string; name: string; minAge: number | null };
export type PlanningPerson = {
  age: number | null;
  /** IDs der Katalogstationen */
  likes: string[];
  dislikes: string[];
  tags: string[];
  /** Bisherige Einsätze je Katalogstation */
  served: Record<string, number>;
};
export type PlanningAvailability = {
  volunteerId: string;
  name: string;
  fromTime: string | null;
  toTime: string | null;
  note: string | null;
};
export type PlanningInfo = {
  stationByTask: Record<string, PlanningStation>;
  /** Tags von Personen, die zur Aufgabe passen, normalisiert mit nameKey */
  tagsByTask: Record<string, string[]>;
  people: Record<string, PlanningPerson>;
  availability: PlanningAvailability[];
};

/** Alles, was beim Einteilen eines Tages hilft. Nur an die Planung ausliefern. */
export async function loadPlanningInfo(
  eventDayId: string,
  tasks: { id: string; name: string }[],
): Promise<PlanningInfo> {
  const [names, profiles, wishes, past, availability] = await Promise.all([
    prisma.stationName.findMany({
      select: { key: true, station: { select: { id: true, name: true, minAge: true, tags: true } } },
    }),
    prisma.volunteerProfile.findMany(),
    prisma.volunteerStationWish.findMany(),
    loadPastShifts(),
    prisma.eventAvailability.findMany({
      where: { eventDayId },
      include: { volunteer: { select: { fullName: true } } },
      orderBy: byName.map((volunteer) => ({ volunteer })),
    }),
  ]);
  const stations = new Map(names.map((n) => [n.key, n.station]));

  const people: Record<string, PlanningPerson> = {};
  const person = (id: string) => (people[id] ??= { age: null, likes: [], dislikes: [], tags: [], served: {} });
  for (const p of profiles) Object.assign(person(p.volunteerId), { age: p.age, tags: p.tags });
  for (const w of wishes) person(w.volunteerId)[w.likes ? "likes" : "dislikes"].push(w.stationId);
  for (const { volunteerId, key } of past) {
    const station = stations.get(key);
    if (!station) continue;
    const { served } = person(volunteerId);
    served[station.id] = (served[station.id] ?? 0) + 1;
  }

  const stationByTask: Record<string, PlanningStation> = {};
  const tagsByTask: Record<string, string[]> = {};
  const personTags = uniqueTags(profiles.flatMap((p) => p.tags));
  for (const t of tasks) {
    const station = stations.get(stationKey(t.name));
    if (station) stationByTask[t.id] = { id: station.id, name: station.name, minAge: station.minAge };
    const stationTags = new Set(station?.tags.map(nameKey));
    // Steht der Tag schon im Namen der Station, muss er dort nicht eigens vergeben sein.
    tagsByTask[t.id] = personTags
      .filter((tag) => stationTags.has(nameKey(tag)) || [t.name, station?.name ?? ""].some((n) => nameContainsTag(n, tag)))
      .map(nameKey);
  }
  return {
    stationByTask,
    tagsByTask,
    people,
    availability: availability.map(({ volunteerId, volunteer, fromTime, toTime, note }) => ({
      volunteerId,
      name: volunteer.fullName,
      fromTime,
      toTime,
      note,
    })),
  };
}
