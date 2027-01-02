import { createHash } from "crypto";
import { AssignmentStatus, CompetingInviteStatus, Prisma } from "@prisma/client";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { notifyVolunteer } from "@/lib/notifications";
import { isPastDay } from "@/lib/shift-confirmation";
import { mailHelperShiftsDropped } from "@/lib/shift-mails";
import { compareSlotsByTime, slotDetails } from "@/lib/slot-context";
import { copyAreas, type StructureArea, type StructureDay, type TemplateDay } from "@/lib/structure";

const bySort = { orderBy: { sortOrder: "asc" } } as const;
const areasInclude = {
  areas: {
    ...bySort,
    include: {
      tasks: {
        ...bySort,
        include: {
          shifts: {
            ...bySort,
            include: {
              slots: {
                orderBy: { index: "asc" },
                include: {
                  assignment: { include: { volunteer: true } },
                  competingInvites: { where: { status: CompetingInviteStatus.PENDING }, select: { id: true } },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.EventDayInclude;

type LoadedDay = Prisma.EventDayGetPayload<{ include: typeof areasInclude }>;
type LoadedShift = LoadedDay["areas"][number]["tasks"][number]["shifts"][number];

const isTaken = (slot: LoadedShift["slots"][number]) => !!slot.assignment?.volunteerId;

function toAreas(day: LoadedDay): StructureArea[] {
  return day.areas.map((a) => ({
    id: a.id,
    name: a.name,
    tasks: a.tasks.map((t) => ({
      id: t.id,
      name: t.name,
      subtitle: t.subtitle,
      shifts: t.shifts.map((s) => ({
        id: s.id,
        label: s.label,
        kind: s.kind,
        startTime: s.startTime,
        endTime: s.endTime,
        slotCount: s.slots.length,
        busy: s.slots.filter(isTaken).length,
      })),
    })),
  }));
}

/** Ändert sich mit dem Aufbau, nicht mit der Belegung: Zusagen während der Bearbeitung stören nicht. */
function versionOf(areas: StructureArea[]): string {
  const json = JSON.stringify(areas, (key, value) => (key === "busy" ? undefined : value));
  return createHash("sha256").update(json).digest("hex");
}

export async function loadEventStructure(eventId: string): Promise<StructureDay[]> {
  const days = await prisma.eventDay.findMany({
    where: { eventId },
    orderBy: { date: "asc" },
    include: areasInclude,
  });
  return days.map((d) => {
    const areas = toAreas(d);
    return { id: d.id, date: d.date.toISOString(), kind: d.kind, version: versionOf(areas), areas };
  });
}

/** Aufbau einer Veranstaltung ohne Helfer, als Grundlage für Vorlagen und Kopien. */
export async function loadTemplateDays(eventId: string): Promise<TemplateDay[]> {
  const days = await prisma.eventDay.findMany({
    where: { eventId },
    orderBy: { date: "asc" },
    include: areasInclude,
  });
  return days.map((d) => ({
    kind: d.kind,
    note: d.note,
    showDispositionGrid: d.showDispositionGrid,
    setupSignupEnabled: d.setupSignupEnabled,
    teardownSignupEnabled: d.teardownSignupEnabled,
    areas: copyAreas(toAreas(d)).filter((a) => a.tasks.length > 0),
  }));
}

const slotRows = (count: number) => Array.from({ length: count }, (_, index) => ({ index }));

const shiftCreate = (s: StructureArea["tasks"][number]["shifts"][number], sortOrder: number) => ({
  label: s.label,
  kind: s.kind,
  startTime: s.startTime,
  endTime: s.endTime,
  sortOrder,
  slots: { create: slotRows(s.slotCount) },
});
const taskCreate = (t: StructureArea["tasks"][number], sortOrder: number) => ({
  name: t.name,
  subtitle: t.subtitle || null,
  sortOrder,
  shifts: { create: t.shifts.map(shiftCreate) },
});
const areaCreate = (a: StructureArea, sortOrder: number) => ({
  name: a.name,
  sortOrder,
  tasks: { create: a.tasks.map(taskCreate) },
});

/** Tage für eine neue Veranstaltung; `start` ist ein reiner Datumswert (Mitternacht UTC). */
export function daysCreateInput(days: TemplateDay[], start: Date): Prisma.EventDayCreateWithoutEventInput[] {
  return days.map(({ areas, ...day }, offset) => ({
    ...day,
    date: addUtcDays(start, offset),
    areas: { create: areas.map(areaCreate) },
  }));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

type DroppedSlot = {
  volunteer: { id: string; userId: string | null; fullName: string; email: string };
  /** Die Person weiß von der Schicht (angefragt, selbst angemeldet oder zugesagt). */
  informed: boolean;
  slot: Parameters<typeof slotDetails>[0];
};

class StructureChangedError extends Error {}
class NeedsConfirmationError extends Error {
  constructor(readonly dropped: DroppedSlot[]) {
    super();
  }
}

export type SaveStructureResult =
  | { status: "saved"; mailFailed: boolean }
  | { status: "changed" }
  | { status: "confirm"; affected: { name: string; shift: string; mail: boolean }[] };

/**
 * Gleicht den Aufbau ab, statt ihn zu ersetzen: Bestehende Schichten und Plätze behalten ihre ID,
 * damit Zusagen, Anfragen und Absage-Links erhalten bleiben. Wegfallende belegte Plätze brauchen `confirmed`.
 */
export async function saveEventStructure(
  event: { id: string; name: string },
  days: { id: string; version: string; areas: StructureArea[] }[],
  confirmed: boolean,
): Promise<SaveStructureResult> {
  const dropped: DroppedSlot[] = [];
  try {
    await prisma.$transaction(
      async (tx) => {
        // Sperre, damit zwei gleichzeitige Speichervorgänge sich nicht überschreiben.
        await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${event.id} FOR UPDATE`;
        for (const day of days) await syncDay(tx, event.id, day, dropped);
        if (dropped.length > 0 && !confirmed) throw new NeedsConfirmationError(dropped);
      },
      { timeout: 30_000 },
    );
  } catch (e) {
    if (e instanceof StructureChangedError) return { status: "changed" };
    if (e instanceof NeedsConfirmationError) {
      return {
        status: "confirm",
        affected: e.dropped.map((d) => {
          const s = slotDetails(d.slot);
          return { name: d.volunteer.fullName, shift: `${s.date}, ${s.time} · ${s.area}`, mail: getsMail(d) };
        }),
      };
    }
    throw e;
  }

  await logActivity({ action: "event.structure", eventId: event.id });
  for (const d of dropped) {
    await logActivity({ action: "shift.dropped", eventId: event.id, person: d.volunteer, slots: [d.slot] });
  }

  const byVolunteer = new Map<string, DroppedSlot[]>();
  for (const d of dropped.filter(getsMail)) {
    byVolunteer.set(d.volunteer.id, [...(byVolunteer.get(d.volunteer.id) ?? []), d]);
  }
  let mailFailed = false;
  for (const list of Array.from(byVolunteer.values())) {
    const slots = list.map((d) => d.slot).sort(compareSlotsByTime);
    await notifyVolunteer(list[0].volunteer, event.id, "SHIFT_DROPPED", slots.map(slotDetails));
    if (!(await mailHelperShiftsDropped(list[0].volunteer, event, slots.map(slotDetails)))) mailFailed = true;
  }
  return { status: "saved", mailFailed };
}

const getsMail = (d: DroppedSlot) => d.informed && !isPastDay(d.slot.shift.task.area.eventDay.date);

async function syncDay(
  tx: Prisma.TransactionClient,
  eventId: string,
  input: { id: string; version: string; areas: StructureArea[] },
  dropped: DroppedSlot[],
) {
  const day = await tx.eventDay.findFirst({ where: { id: input.id, eventId }, include: areasInclude });
  if (!day || versionOf(toAreas(day)) !== input.version) throw new StructureChangedError();

  const areas = new Map(day.areas.map((a) => [a.id, a]));
  const keep = new Set<string>();
  const existing = <T,>(map: Map<string, T>, id: string | undefined): T | null => {
    if (!id) return null;
    const row = map.get(id);
    // Unbekannte oder doppelt verwendete ID: lieber abbrechen als falsch zuordnen.
    if (!row || keep.has(id)) throw new StructureChangedError();
    keep.add(id);
    return row;
  };

  const dropSlots: string[] = [];
  const noteDropped = (
    slots: LoadedShift["slots"],
    shift: LoadedShift,
    task: { name: string },
    area: { name: string },
  ) => {
    for (const slot of slots) {
      const a = slot.assignment;
      if (!a?.volunteer) {
        dropSlots.push(slot.id);
        continue;
      }
      const { label, startTime, endTime } = shift;
      dropped.push({
        volunteer: a.volunteer,
        informed: a.status !== AssignmentStatus.DRAFT || a.inviteSentAt !== null,
        slot: {
          index: slot.index,
          shift: { label, startTime, endTime, task: { name: task.name, area: { name: area.name, eventDay: day } } },
        },
      });
    }
  };

  const creates: (() => Promise<unknown>)[] = [];
  for (const [ai, a] of Array.from(input.areas.entries())) {
    const area = existing(areas, a.id);
    if (!area) {
      creates.push(() => tx.dispositionArea.create({ data: { eventDayId: day.id, ...areaCreate(a, ai) } }));
      continue;
    }
    if (area.name !== a.name || area.sortOrder !== ai) {
      await tx.dispositionArea.update({ where: { id: area.id }, data: { name: a.name, sortOrder: ai } });
    }
    const tasks = new Map(area.tasks.map((t) => [t.id, t]));
    for (const [ti, t] of Array.from(a.tasks.entries())) {
      const task = existing(tasks, t.id);
      if (!task) {
        creates.push(() => tx.dispositionTask.create({ data: { areaId: area.id, ...taskCreate(t, ti) } }));
        continue;
      }
      await tx.dispositionTask.update({
        where: { id: task.id },
        data: { name: t.name, subtitle: t.subtitle || null, sortOrder: ti },
      });
      const shifts = new Map(task.shifts.map((s) => [s.id, s]));
      for (const [si, s] of Array.from(t.shifts.entries())) {
        const shift = existing(shifts, s.id);
        if (!shift) {
          creates.push(() => tx.shift.create({ data: { taskId: task.id, ...shiftCreate(s, si) } }));
          continue;
        }
        const { label, kind, startTime, endTime } = s;
        await tx.shift.update({ where: { id: shift.id }, data: { label, kind, startTime, endTime, sortOrder: si } });

        const surplus = shift.slots.length - s.slotCount;
        if (surplus > 0) {
          // Zuerst ganz freie Plätze, dann angefragte, zuletzt belegte; jeweils von hinten.
          const weight = (x: (typeof shift.slots)[number]) => (isTaken(x) ? 2 : x.competingInvites.length > 0 ? 1 : 0);
          const order = [...shift.slots].sort((x, y) => weight(x) - weight(y) || y.index - x.index);
          noteDropped(order.slice(0, surplus), shift, task, area);
          dropSlots.push(...order.slice(0, surplus).filter(isTaken).map((x) => x.id));
        } else if (surplus < 0) {
          const used = new Set(shift.slots.map((x) => x.index));
          const free: number[] = [];
          for (let i = 0; free.length < -surplus; i++) if (!used.has(i)) free.push(i);
          creates.push(() => tx.shiftSlot.createMany({ data: free.map((index) => ({ shiftId: shift.id, index })) }));
        }
      }
    }
  }

  // Alles, was im Editor nicht mehr vorkommt, entfällt samt Plätzen.
  const gone = { areas: [] as string[], tasks: [] as string[], shifts: [] as string[] };
  for (const area of day.areas) {
    if (!keep.has(area.id)) gone.areas.push(area.id);
    for (const task of area.tasks) {
      if (!keep.has(task.id)) gone.tasks.push(task.id);
      for (const shift of task.shifts) {
        if (keep.has(shift.id)) continue;
        gone.shifts.push(shift.id);
        noteDropped(shift.slots, shift, task, area);
      }
    }
  }

  // Kam inzwischen eine Zusage auf einen frei geglaubten Platz, darf er nicht unbemerkt verschwinden.
  const takenIds = new Set(
    day.areas.flatMap((a) => a.tasks.flatMap((t) => t.shifts.flatMap((s) => s.slots.filter(isTaken).map((x) => x.id)))),
  );
  const freeIds = dropSlots.filter((x) => !takenIds.has(x));
  const { count } = await tx.shiftSlot.deleteMany({
    where: {
      id: { in: freeIds },
      OR: [{ assignment: { is: null } }, { assignment: { is: { volunteerId: null } } }],
    },
  });
  if (count !== freeIds.length) throw new StructureChangedError();
  await tx.shiftSlot.deleteMany({ where: { id: { in: dropSlots.filter((x) => takenIds.has(x)) } } });
  await tx.shift.deleteMany({ where: { id: { in: gone.shifts } } });
  await tx.dispositionTask.deleteMany({ where: { id: { in: gone.tasks } } });
  await tx.dispositionArea.deleteMany({ where: { id: { in: gone.areas } } });
  for (const create of creates) await create();
}
