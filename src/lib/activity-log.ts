import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ACTIVITY_GROUPS, type ActivityAction, type ActivityPage, type ActivityVia } from "@/lib/activity-labels";
import { getAppSession } from "@/lib/api-session";
import { prisma } from "@/lib/prisma";
import { slotDetails } from "@/lib/slot-context";

const KEEP_DAYS = 365;
const PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
export const DELETED_PERSON = "Gelöschte Person";

type Person = { id: string; fullName: string };
type Actor =
  /** Konto; ohne Angabe die angemeldete Person */
  | { userId: string; via?: ActivityVia }
  /** Persönlicher Link aus einer E-Mail, ohne Anmeldung */
  | { volunteer: Person }
  | "system"
  | "unknown";

type Entry = {
  action: ActivityAction;
  actor?: Actor;
  eventId?: string;
  /** Betroffene Person aus dem Helfer-Pool */
  person?: Person | null;
  personId?: string;
  /** Betroffenes Benutzerkonto, wenn es nicht um einen Helfer geht */
  account?: string;
  /** Je Schicht entsteht eine eigene Zeile */
  slots?: Parameters<typeof slotDetails>[0][];
  /** Wie slots, wenn nur die IDs bekannt sind */
  slotIds?: string[];
  /** Ohne Namen von Helfern, sonst blieben sie nach dem Löschen der Person stehen. */
  details?: string | null;
};

async function describeActor(actor: Actor | undefined) {
  if (actor === "system") return { via: "system", actorName: "EventDispo" };
  if (actor === "unknown") return { via: "app", actorName: "Unbekannt" };
  if (actor && "volunteer" in actor) {
    return { via: "link", actorName: actor.volunteer.fullName, actorVolunteerId: actor.volunteer.id };
  }
  const userId = actor?.userId ?? (await getAppSession()).user?.userId;
  const user = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }) : null;
  return { via: actor?.via ?? "app", actorName: user?.name ?? "Unbekannt", actorUserId: user ? userId : undefined };
}

function loadSlots(ids: string[]) {
  return prisma.shiftSlot.findMany({
    where: { id: { in: ids } },
    include: { shift: { include: { task: { include: { area: { include: { eventDay: true } } } } } } },
  });
}

let lastCleanup = 0;
async function removeExpired() {
  if (Date.now() - lastCleanup < DAY_MS) return;
  lastCleanup = Date.now();
  await prisma.activityLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * DAY_MS) } } });
}

/** Hält fest, was gerade gespeichert wurde. Ein Fehler hier darf die eigentliche Aktion nicht scheitern lassen. */
export async function logActivity(entry: Entry): Promise<void> {
  const { action, eventId, account, details } = entry;
  try {
    const slots = entry.slotIds ? await loadSlots(entry.slotIds) : entry.slots;
    if (slots?.length === 0) return;
    const person =
      entry.person ??
      (entry.personId
        ? await prisma.volunteer.findUnique({ where: { id: entry.personId }, select: { id: true, fullName: true } })
        : null);
    const [actor, event] = await Promise.all([
      describeActor(entry.actor),
      eventId ? prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true } }) : null,
    ]);
    const base = {
      action,
      ...actor,
      personName: person?.fullName ?? account,
      personVolunteerId: person?.id,
      details: details || null,
      eventId: event?.id,
      eventName: event?.name,
    };
    const rows = slots?.map((slot) => {
      const s = slotDetails(slot);
      return { ...base, shift: `${s.date}, ${s.time} · ${s.area} · ${s.shift}` };
    });
    await prisma.activityLog.createMany({ data: rows ?? [base] });
    await removeExpired();
  } catch (e) {
    console.error("[protokoll]", e);
  }
}

/** Nach dem Löschen von Helfern bleiben die Vorgänge nachvollziehbar, aber ohne Namen. */
export async function anonymizeActivity(tx: Prisma.TransactionClient, volunteerIds: string[]) {
  await tx.activityLog.updateMany({
    where: { personVolunteerId: { in: volunteerIds } },
    data: { personName: DELETED_PERSON, personVolunteerId: null },
  });
  await tx.activityLog.updateMany({
    where: { actorVolunteerId: { in: volunteerIds } },
    data: { actorName: DELETED_PERSON, actorVolunteerId: null },
  });
}

/** Beginn eines Kalendertags in Deutschland. Die Uhr wird nie vor 1 Uhr UTC umgestellt. */
function startOfDay(date: string): Date {
  const utc = new Date(`${date}T00:00:00Z`);
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" });
  return new Date(utc.getTime() - Number(hour.format(utc)) * 60 * 60 * 1000);
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)));
const querySchema = z.object({
  q: z.string().trim().max(200).optional(),
  /** Einzelne Aktion oder eine ganze Gruppe wie „shift“ */
  action: z.string().max(60).optional(),
  event: z.string().max(60).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  cursor: z.string().max(60).optional(),
});

/** Eine Seite des Protokolls, neueste zuerst. null bei ungültigen Filtern. */
export async function loadActivity(params: URLSearchParams, onlyEventId?: string): Promise<ActivityPage | null> {
  const given = Object.fromEntries(Array.from(params).filter(([, v]) => v !== ""));
  const parsed = querySchema.safeParse(given);
  if (!parsed.success) return null;
  const { q, action, event, from, to, cursor } = parsed.data;

  const where: Prisma.ActivityLogWhereInput = {
    eventId: onlyEventId ?? event,
    ...(action && { action: action in ACTIVITY_GROUPS ? { startsWith: `${action}.` } : action }),
    createdAt: {
      ...(from && { gte: startOfDay(from) }),
      ...(to && { lt: startOfDay(new Date(Date.parse(to) + DAY_MS).toISOString().slice(0, 10)) }),
    },
    // Jedes Wort muss vorkommen, aber nicht im selben Feld: „huber theke“ findet Person und Station.
    AND: (q?.split(/\s+/).filter(Boolean) ?? []).map((word) => {
      const contains = { contains: word, mode: "insensitive" as const };
      return {
        OR: [
          { actorName: contains },
          { personName: contains },
          { shift: contains },
          { details: contains },
          { eventName: contains },
        ],
      };
    }),
  };
  const rows = await prisma.activityLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const page = rows.slice(0, PAGE_SIZE);
  return {
    rows: page.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      action: r.action,
      via: r.via as ActivityVia,
      actorName: r.actorName,
      personName: r.personName,
      shift: r.shift,
      details: r.details,
      eventName: r.eventName,
      eventId: r.eventId,
    })),
    next: rows.length > PAGE_SIZE ? page[page.length - 1].id : null,
  };
}
