import { Prisma } from "@prisma/client";
import { GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME } from "@/lib/general-signup-layout";
import { prisma } from "@/lib/prisma";
import { templateDaysSchema } from "@/lib/structure";
import { nameKey } from "@/lib/tags";

export const stationKey = nameKey;

export type CatalogStation = {
  id: string;
  name: string;
  minAge: number | null;
  tags: string[];
  names: { key: string; label: string }[];
};
export type UnassignedName = { key: string; label: string; uses: number };

/** Findet die Katalogstation zu Stationsnamen aus Schichtplänen; Schlüssel ist stationKey(name). */
export async function stationsByName(names: string[]) {
  const rows = await prisma.stationName.findMany({
    where: { key: { in: Array.from(new Set(names.map(stationKey))) } },
    select: { key: true, station: { select: { id: true, name: true, minAge: true } } },
  });
  return new Map(rows.map((r) => [r.key, r.station]));
}

export async function listStations(): Promise<CatalogStation[]> {
  const rows = await prisma.station.findMany({
    orderBy: { name: "asc" },
    include: { names: { orderBy: { label: "asc" }, select: { key: true, label: true } } },
  });
  return rows.map(({ id, name, minAge, tags, names }) => ({ id, name, minAge, tags, names }));
}

/** Stationsnamen aus Veranstaltungen und Vorlagen, die noch zu keiner Katalogstation gehören. */
export async function listUnassignedNames(): Promise<UnassignedName[]> {
  const general = [GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME];
  const [used, templates, known] = await Promise.all([
    prisma.dispositionTask.groupBy({
      by: ["name"],
      where: { area: { name: { notIn: general } } },
      _count: { _all: true },
    }),
    prisma.eventTemplate.findMany({ select: { days: true } }),
    prisma.stationName.findMany({ select: { key: true } }),
  ]);
  const taken = new Set(known.map((k) => k.key));
  const found = new Map<string, UnassignedName>();
  const add = (label: string, uses: number) => {
    const key = stationKey(label);
    if (taken.has(key)) return;
    const entry = found.get(key);
    if (entry) entry.uses += uses;
    else found.set(key, { key, label, uses });
  };
  for (const u of used) add(u.name, u._count._all);
  for (const t of templates) {
    for (const area of templateDaysSchema.parse(t.days).flatMap((d) => d.areas)) {
      if (!general.includes(area.name)) area.tasks.forEach((task) => add(task.name, 0));
    }
  }
  return Array.from(found.values()).sort((a, b) => a.label.localeCompare(b.label, "de"));
}

/** Neue Katalogstation, die auch in Schichtplänen unter ihrem Namen gefunden wird */
export const newStationData = (name: string, minAge: number | null) => ({
  name,
  minAge,
  names: { create: { key: stationKey(name), label: name } },
});

/** Eindeutigkeit verletzt: Station oder Name ist schon vergeben. */
export function isDuplicate(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}
