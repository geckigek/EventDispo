import { createHash } from "node:crypto";
import { AssignmentStatus, CompetingInviteStatus, OfferBundleStatus, SelfSignupStatus } from "@prisma/client";
import { windowCoversShift } from "@/lib/availability";
import { GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME } from "@/lib/general-signup-layout";
import { matchingTags, personHints, type Hint } from "@/lib/person-hints";
import { byName } from "@/lib/person-name";
import { loadPlanningInfo } from "@/lib/planning-info";
import { prisma } from "@/lib/prisma";
import { shiftTimesOverlap } from "@/lib/shift-time-overlap";

type Times = { startTime: string; endTime: string | null };

export type SuggestedShift = Times & {
  id: string;
  area: string;
  task: string;
  label: string;
  /** Freie Plätze mit der vorgeschlagenen Person */
  slots: { id: string; volunteerId: string | null }[];
  /** Alle, die die Schicht übernehmen könnten, die passendsten zuerst */
  candidates: {
    id: string;
    hints: Hint[];
    /** Hat zu dieser Zeit schon eine Schicht oder Anfrage */
    busy: boolean;
  }[];
  /** Personen, die nur wegen ihres unbekannten Alters nicht infrage kommen */
  ageUnknown: number;
};
export type PlanSuggestion = {
  shifts: SuggestedShift[];
  /** shifts: bereits eingeteilte Schichten in der ganzen Veranstaltung */
  people: Record<string, { name: string; shifts: number }>;
};

export type PlanChoice = { slotId: string; volunteerId: string };

type PlanScope = {
  areaId?: string | null;
  /** Ersatz nach Absagen: nur diese Plätze; askLast kommt erst nach allen anderen dran, „Bitte nicht“ gar nicht. */
  replace?: { slotIds: Set<string>; askLast: Set<string> };
};

type Candidate = { id: string; hints: Hint[]; dislikes: boolean; offered: boolean; fit: number };

const RESERVING = { notIn: [AssignmentStatus.DECLINED, AssignmentStatus.SUPERSEDED] };
const overlaps = (a: Times, b: Times) => shiftTimesOverlap(a.startTime, a.endTime, b.startTime, b.endTime);

/** Warum passt die Wahl nicht? null, wenn sie passt. Merkt sich passende Wahlen in taken. */
function checkChoice(
  shifts: Awaited<ReturnType<typeof loadOpenShifts>>["shifts"],
  taken: Map<string, Times[]>,
  { slotId, volunteerId }: PlanChoice,
): string | null {
  const open = shifts.find((s) => s.slots.some((slot) => slot.id === slotId));
  if (!open) return "Der Platz ist nicht frei.";
  if (!open.candidates.some((c) => c.id === volunteerId)) return "Die Person kommt für diese Schicht nicht infrage.";
  const times = taken.get(volunteerId) ?? [];
  if (times.some((t) => overlaps(t, open.shift))) return "Die Person hat zu dieser Zeit schon eine Schicht.";
  taken.set(volunteerId, [...times, open.shift]);
  return null;
}

/** Freie Plätze eines Tages und wer sie übernehmen könnte. */
async function loadOpenShifts(eventId: string, eventDayId: string) {
  const inDay = { shift: { task: { area: { eventDayId } } } };
  const notExpired = { OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] };
  const shiftSlot = { select: { id: true, shift: { select: { id: true, startTime: true, endTime: true } } } };

  const [areas, volunteers, assigned, invites, options, rejected, available] = await Promise.all([
    prisma.dispositionArea.findMany({
      // Der allgemeine Auf- und Abbau mit seinen vielen Plätzen bleibt der Selbstanmeldung überlassen.
      where: { eventDayId, name: { notIn: [GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME] } },
      orderBy: { sortOrder: "asc" },
      include: {
        tasks: {
          orderBy: { sortOrder: "asc" },
          include: {
            shifts: {
              orderBy: { sortOrder: "asc" },
              include: { slots: { orderBy: { index: "asc" }, include: { assignment: true } } },
            },
          },
        },
      },
    }),
    prisma.volunteer.findMany({ select: { id: true, fullName: true }, orderBy: byName }),
    prisma.assignment.findMany({
      where: {
        volunteerId: { not: null },
        status: RESERVING,
        shiftSlot: { shift: { task: { area: { eventDay: { eventId } } } } },
      },
      select: {
        volunteerId: true,
        shiftSlot: {
          select: {
            shift: { select: { startTime: true, endTime: true, task: { select: { area: { select: { eventDayId: true } } } } } },
          },
        },
      },
    }),
    prisma.slotCompetingInvite.findMany({
      where: {
        shiftSlot: inDay,
        OR: [{ status: CompetingInviteStatus.DECLINED }, { status: CompetingInviteStatus.PENDING, ...notExpired }],
      },
      select: { volunteerId: true, status: true, shiftSlot },
    }),
    prisma.offerBundleOption.findMany({
      where: {
        shiftSlot: inDay,
        bundle: { OR: [{ status: OfferBundleStatus.CANCELLED }, { status: OfferBundleStatus.OPEN, ...notExpired }] },
      },
      select: { bundle: { select: { volunteerId: true, status: true } }, shiftSlot },
    }),
    prisma.selfSignupRequest.findMany({
      where: { shiftSlot: inDay, status: SelfSignupStatus.REJECTED },
      select: { volunteerId: true, shiftSlot: { select: { shiftId: true } } },
    }),
    prisma.eventAvailability.findMany({ where: { eventDay: { eventId } }, select: { volunteerId: true } }),
  ]);
  const planning = await loadPlanningInfo(
    eventDayId,
    areas.flatMap((a) => a.tasks),
  );

  const windows = new Map(planning.availability.map((a) => [a.volunteerId, a]));
  const gaveTimes = new Set(available.map((a) => a.volunteerId));
  /** Abgelehnte Schichten je Person */
  const declined = new Map<string, (Times & { id: string })[]>();
  const rejectedShift = new Set(rejected.map((r) => `${r.volunteerId} ${r.shiftSlot.shiftId}`));
  /** Zeiten je Person, die schon vergeben oder angefragt sind */
  const busy = new Map<string, Times[]>();
  const askedSlots = new Set<string>();
  const counts = new Map<string, number>();
  const push = <T>(map: Map<string, T[]>, id: string, value: T) => void map.set(id, [...(map.get(id) ?? []), value]);

  for (const { volunteerId, shiftSlot: s } of assigned) {
    if (!volunteerId) continue;
    counts.set(volunteerId, (counts.get(volunteerId) ?? 0) + 1);
    if (s.shift.task.area.eventDayId === eventDayId) push(busy, volunteerId, s.shift);
  }
  const answers = [
    ...invites.map((i) => ({ ...i, open: i.status === CompetingInviteStatus.PENDING })),
    ...options.map((o) => ({ ...o.bundle, shiftSlot: o.shiftSlot, open: o.bundle.status === OfferBundleStatus.OPEN })),
  ];
  for (const { volunteerId, shiftSlot: s, open } of answers) {
    push(open ? busy : declined, volunteerId, s.shift);
    if (open) askedSlots.add(s.id);
  }

  /** Kommt die Person für die Schicht infrage? Andere Einteilungen prüft erst der Vorschlag. */
  function couldTake(volunteerId: string, shift: Times & { id: string }): boolean {
    const no = declined.get(volunteerId) ?? [];
    if (no.some((s) => s.id === shift.id) || rejectedShift.has(`${volunteerId} ${shift.id}`)) return false;
    // Nach einer Absage gelten die angegebenen Zeiten. Ohne Angabe ist nur die abgesagte Uhrzeit tabu.
    const window = windows.get(volunteerId);
    if (window) return windowCoversShift(window, shift);
    return !gaveTimes.has(volunteerId) && !no.some((s) => overlaps(s, shift));
  }

  const shifts = areas.flatMap((area) =>
    area.tasks.flatMap((task) =>
      task.shifts.flatMap((shift) => {
        const slots = shift.slots.filter((s) => !s.isClosed && !s.assignment?.volunteerId && !askedSlots.has(s.id));
        if (slots.length === 0) return [];
        const station = planning.stationByTask[task.id];
        let ageUnknown = 0;
        const candidates: Candidate[] = [];
        for (const { id } of volunteers) {
          if (!couldTake(id, shift)) continue;
          const p = planning.people[id];
          if (station?.minAge && p?.age == null) {
            ageUnknown++;
            continue;
          }
          if (station?.minAge && p.age! < station.minAge) continue;
          const offered = windows.has(id);
          const likes =
            (!!station && !!p?.likes.includes(station.id)) || matchingTags(planning, task.id, id).length > 0;
          const served = !!station && !!p?.served[station.id];
          candidates.push({
            id,
            offered,
            dislikes: !!station && !!p?.dislikes.includes(station.id),
            fit: (offered ? 4 : 0) + (likes ? 2 : 0) + (served ? 1 : 0),
            hints: [
              ...(offered ? [{ text: "hat diese Zeit angeboten", tone: "good" as const }] : []),
              ...personHints(planning, task.id, id),
            ],
          });
        }
        return [{ shift, area: area.name, areaId: area.id, task: task.name, slots, candidates, ageUnknown }];
      }),
    ),
  );
  return { shifts, volunteers, busy, counts };
}

/**
 * Schlägt für jeden freien Platz eine Person vor, speichert aber nichts.
 * Reihenfolge: passende Zeit, Wunsch oder passender Tag, Erfahrung; bei gleicher Eignung, wer bisher weniger Schichten hat.
 * „Bitte nicht“ kommt erst zum Zug, wenn sonst niemand bleibt.
 * Mit preset wird nichts berechnet, sondern die vorhandene Wahl gezeigt, soweit sie noch passt.
 */
export async function suggestPlan(
  eventId: string,
  eventDayId: string,
  { areaId, replace }: PlanScope = {},
  preset?: PlanChoice[],
): Promise<PlanSuggestion> {
  const { shifts: all, volunteers, busy, counts } = await loadOpenShifts(eventId, eventDayId);
  const shifts = all
    .filter((s) => !areaId || s.areaId === areaId)
    .map((s) => (replace ? { ...s, slots: s.slots.filter((slot) => replace.slotIds.has(slot.id)) } : s))
    .filter((s) => s.slots.length > 0);
  const before = new Map(counts);
  const busyBefore = new Map(busy);

  // Bei Gleichstand je Veranstaltung eine andere Reihenfolge, sonst träfe es immer den Anfang des Alphabets.
  const draw = new Map(volunteers.map((v) => [v.id, createHash("sha256").update(eventId + v.id).digest("hex")]));
  const late = (c: Candidate) => Number(!!replace?.askLast.has(c.id) && !c.offered);
  const compare = (a: Candidate, b: Candidate) =>
    Number(a.dislikes) - Number(b.dislikes) ||
    late(a) - late(b) ||
    b.fit - a.fit ||
    (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) ||
    (draw.get(a.id)! < draw.get(b.id)! ? -1 : 1);

  for (const s of shifts) s.candidates.sort(compare);

  if (preset) {
    const taken = new Map(busy);
    const chosen = new Map(
      preset.filter((c) => checkChoice(all, taken, c) === null).map((c) => [c.slotId, c.volunteerId]),
    );
    return toSuggestion((slotId) => chosen.get(slotId) ?? null);
  }

  const open = shifts.map((s) => ({ ...s, picked: [] as string[] }));
  for (const allowDislikes of replace ? [false] : [false, true]) {
    const waiting = open.map((shift) => ({
      shift,
      free: shift.candidates.filter(
        (c) => (allowDislikes || !c.dislikes) && !busy.get(c.id)?.some((t) => overlaps(t, shift.shift)),
      ),
    }));
    for (;;) {
      // Immer zuerst die Schicht mit der knappsten Auswahl, damit möglichst wenige Plätze leer bleiben.
      const spare = ({ shift, free }: (typeof waiting)[number]) =>
        free.length - (shift.slots.length - shift.picked.length);
      const fillable = waiting.filter((w) => w.free.length > 0 && w.shift.picked.length < w.shift.slots.length);
      if (fillable.length === 0) break;
      const { shift, free } = fillable.reduce((x, y) => (spare(y) < spare(x) ? y : x));
      const { id } = free.reduce((x, y) => (compare(y, x) < 0 ? y : x));
      shift.picked.push(id);
      busy.set(id, [...(busy.get(id) ?? []), shift.shift]);
      counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const w of waiting) {
        if (overlaps(w.shift.shift, shift.shift)) w.free = w.free.filter((c) => c.id !== id);
      }
    }
  }

  const result = new Map(open.flatMap((s) => s.slots.map((slot, i) => [slot.id, s.picked[i] ?? null] as const)));
  return toSuggestion((slotId) => result.get(slotId) ?? null);

  function toSuggestion(personFor: (slotId: string) => string | null): PlanSuggestion {
    return {
      shifts: shifts.map(({ shift, area, task, slots, candidates, ageUnknown }) => ({
        id: shift.id,
        area,
        task,
        label: shift.label,
        startTime: shift.startTime,
        endTime: shift.endTime,
        slots: slots.map((s) => ({ id: s.id, volunteerId: personFor(s.id) })),
        candidates: candidates.map(({ id, hints }) => ({
          id,
          hints,
          busy: !!busyBefore.get(id)?.some((t) => overlaps(t, shift)),
        })),
        ageUnknown,
      })),
      people: Object.fromEntries(volunteers.map((v) => [v.id, { name: v.fullName, shifts: before.get(v.id) ?? 0 }])),
    };
  }
}

/** Prüft eine Auswahl, ohne etwas zu speichern. Gibt zu jeder unpassenden Wahl den Grund zurück. */
export async function findPlanProblems(eventId: string, eventDayId: string, choices: PlanChoice[]) {
  const { shifts, busy } = await loadOpenShifts(eventId, eventDayId);
  const taken = new Map(busy);
  const slots = new Set<string>();
  return choices.flatMap((choice) => {
    const reason = slots.has(choice.slotId) ? "Der Platz kommt mehrfach vor." : checkChoice(shifts, taken, choice);
    slots.add(choice.slotId);
    return reason ? [{ ...choice, reason }] : [];
  });
}

/**
 * Übernimmt freigegebene Vorschläge als nicht angefragte Einteilungen. Was inzwischen nicht mehr passt,
 * wird ausgelassen. Gibt die gespeicherten Einteilungen zurück.
 */
export async function applyPlan(eventId: string, eventDayId: string, choices: PlanChoice[]): Promise<PlanChoice[]> {
  const { shifts, busy } = await loadOpenShifts(eventId, eventDayId);

  return prisma.$transaction(async (tx) => {
    // Gleichzeitige Übernahmen desselben Tages nacheinander, sonst wären Überschneidungen möglich.
    await tx.$queryRaw`SELECT 1 FROM "EventDay" WHERE "id" = ${eventDayId} FOR UPDATE`;
    const current = await tx.assignment.findMany({
      where: {
        volunteerId: { in: choices.map((c) => c.volunteerId) },
        status: RESERVING,
        shiftSlot: { shift: { task: { area: { eventDayId } } } },
      },
      select: { volunteerId: true, shiftSlot: { select: { shift: { select: { startTime: true, endTime: true } } } } },
    });
    const taken = new Map(busy);
    for (const a of current) taken.set(a.volunteerId!, [...(taken.get(a.volunteerId!) ?? []), a.shiftSlot.shift]);

    const saved: PlanChoice[] = [];
    for (const { slotId, volunteerId } of choices) {
      const before = taken.get(volunteerId) ?? [];
      if (checkChoice(shifts, taken, { slotId, volunteerId })) continue;

      const draft = { volunteerId, status: AssignmentStatus.DRAFT, inviteSentAt: null };
      let { count } = await tx.assignment.updateMany({ where: { shiftSlotId: slotId, volunteerId: null }, data: draft });
      if (count === 0) {
        ({ count } = await tx.assignment.createMany({ data: [{ shiftSlotId: slotId, ...draft }], skipDuplicates: true }));
      }
      if (count === 0) taken.set(volunteerId, before);
      else saved.push({ slotId, volunteerId });
    }
    return saved;
  });
}
