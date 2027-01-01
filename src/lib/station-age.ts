import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stationKey, stationsByName } from "@/lib/stations";

type Person = { id: string; fullName: string };
type AgeIssue = { person: string; station: string; minAge: number; tooYoung: boolean };

/** Personen, die für eine der Stationen zu jung sind oder deren Alter nicht bekannt ist. */
export async function findAgeIssues(people: Person[], taskNames: string[]): Promise<AgeIssue[]> {
  const stations = await stationsByName(taskNames);
  const limited = Array.from(new Set(taskNames.map(stationKey))).flatMap((key) => {
    const s = stations.get(key);
    return s?.minAge ? [{ name: s.name, minAge: s.minAge }] : [];
  });
  if (limited.length === 0) return [];

  const profiles = await prisma.volunteerProfile.findMany({ where: { volunteerId: { in: people.map((p) => p.id) } } });
  const ages = new Map(profiles.map((p) => [p.volunteerId, p.age]));
  return people.flatMap((p) => {
    const age = ages.get(p.id) ?? null;
    return limited
      .filter((s) => age === null || age < s.minAge)
      .map((s) => ({ person: p.fullName, station: s.name, minAge: s.minAge, tooYoung: age !== null }));
  });
}

/**
 * Antwort, wenn jemand nicht auf die Stationen darf, sonst null. Bekannt zu junge Personen werden immer
 * abgelehnt; bei unbekanntem Alter entscheidet die Planung (confirmAge, dann erneut mit ageConfirmed).
 */
export async function checkStationAge(
  people: Person[],
  taskNames: string[],
  ageConfirmed = false,
): Promise<NextResponse | null> {
  const issues = await findAgeIssues(people, taskNames);
  const tooYoung = issues.find((i) => i.tooYoung);
  if (tooYoung) {
    return NextResponse.json(
      {
        error: `„${tooYoung.station}“ ist erst ab ${tooYoung.minAge} Jahren. ${tooYoung.person} ist jünger eingetragen. Stimmt das nicht mehr, ändere das Alter im Helfer-Pool.`,
      },
      { status: 409 },
    );
  }
  if (issues.length === 0 || ageConfirmed) return null;
  const names = Array.from(new Set(issues.map((i) => i.person))).join(", ");
  const { station, minAge } = issues.reduce((a, b) => (b.minAge > a.minAge ? b : a));
  return NextResponse.json(
    {
      error: `„${station}“ ist erst ab ${minAge} Jahren. Das Alter ist nicht bekannt von: ${names}. Trotzdem fortfahren?`,
      confirmAge: true,
    },
    { status: 409 },
  );
}
