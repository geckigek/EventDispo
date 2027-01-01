import { byName } from "@/lib/person-name";
import { prisma } from "@/lib/prisma";
import { loadPastShifts } from "@/lib/station-history";
import { stationKey } from "@/lib/stations";

export type PlanningStation = { id: string; name: string; minAge: number | null };
export type PlanningPerson = {
  age: number | null;
  /** IDs der Katalogstationen */
  likes: string[];
  dislikes: string[];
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
      select: { key: true, station: { select: { id: true, name: true, minAge: true } } },
    }),
    prisma.volunteerProfile.findMany({ where: { age: { not: null } } }),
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
  const person = (id: string) => (people[id] ??= { age: null, likes: [], dislikes: [], served: {} });
  for (const p of profiles) person(p.volunteerId).age = p.age;
  for (const w of wishes) person(w.volunteerId)[w.likes ? "likes" : "dislikes"].push(w.stationId);
  for (const { volunteerId, key } of past) {
    const station = stations.get(key);
    if (!station) continue;
    const { served } = person(volunteerId);
    served[station.id] = (served[station.id] ?? 0) + 1;
  }

  const stationByTask: Record<string, PlanningStation> = {};
  for (const t of tasks) {
    const station = stations.get(stationKey(t.name));
    if (station) stationByTask[t.id] = station;
  }
  return {
    stationByTask,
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
