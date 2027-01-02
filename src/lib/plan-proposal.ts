import { randomUUID } from "crypto";
import { z } from "zod";
import { logActivity } from "@/lib/activity-log";
import { applyPlan, findPlanProblems, type PlanChoice } from "@/lib/plan-suggest";
import { prisma } from "@/lib/prisma";

export const planChoicesSchema = z
  .array(z.object({ slotId: z.string().min(1), volunteerId: z.string().min(1) }))
  .min(1)
  .max(2000);

export type ProposalInfo = { id: string; source: string; note: string | null; count: number; createdAt: string };

/** Abgelegter Vorschlag einer KI für diesen Tag. */
export async function loadProposal(eventDayId: string): Promise<(ProposalInfo & { choices: PlanChoice[] }) | null> {
  const row = await prisma.planProposal.findUnique({ where: { eventDayId } });
  if (!row) return null;
  const choices = planChoicesSchema.parse(row.choices);
  return {
    id: row.id,
    source: row.source,
    note: row.note,
    count: choices.length,
    createdAt: row.createdAt.toISOString(),
    choices,
  };
}

/** Legt den Vorschlag ab und ersetzt einen älteren. Verstößt er gegen die Regeln, wird nichts gespeichert. */
export async function saveProposal(
  eventId: string,
  eventDayId: string,
  choices: PlanChoice[],
  source: string,
  note: string | null,
) {
  const problems = await findPlanProblems(eventId, eventDayId, choices);
  if (problems.length > 0) return problems;
  // Neue ID, damit eine gerade geprüfte ältere Fassung nicht versehentlich die neue erledigt.
  const data = { id: randomUUID(), source, note, choices, createdAt: new Date() };
  await prisma.planProposal.upsert({ where: { eventDayId }, create: { eventDayId, ...data }, update: data });
  return [];
}

/**
 * Trägt die freigegebenen Einteilungen ein, ohne E-Mails zu verschicken, und hält sie im Protokoll fest.
 * Stammen sie aus dem Vorschlag einer KI, ist er damit erledigt. Gibt die Zahl der besetzten Plätze zurück.
 */
export async function acceptPlan(
  eventId: string,
  eventDayId: string,
  choices: PlanChoice[],
  proposalId?: string,
  actor?: Parameters<typeof logActivity>[0]["actor"],
): Promise<number> {
  const entered = await applyPlan(eventId, eventDayId, choices);
  for (const { slotId, volunteerId } of entered) {
    await logActivity({
      action: "shift.assigned",
      actor,
      eventId,
      personId: volunteerId,
      slotIds: [slotId],
      details: proposalId ? "Aus dem Vorschlag einer KI" : "Aus „Plan vorschlagen“",
    });
  }
  if (proposalId) await removeProposal(proposalId, eventDayId);
  return entered.length;
}

/** Übernommen oder verworfen */
export async function removeProposal(id: string, eventDayId: string) {
  await prisma.planProposal.deleteMany({ where: { id, eventDayId } });
}
