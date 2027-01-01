import { DayDispositionKind, ShiftKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Feste Namen – Auswertung in Schichtplan-Übersicht. */
export const GENERAL_SETUP_AREA_NAME = "Allgemeiner Aufbau";
export const GENERAL_TEARDOWN_AREA_NAME = "Allgemeiner Abbau";

const GENERAL_SLOT_COUNT = 35;

export function dayKindUsesSetupPool(kind: DayDispositionKind): boolean {
  return kind === DayDispositionKind.SETUP || kind === DayDispositionKind.SETUP_AND_EVENT;
}

export function dayKindUsesTeardownPool(kind: DayDispositionKind): boolean {
  return kind === DayDispositionKind.TEARDOWN || kind === DayDispositionKind.TEARDOWN_AND_EVENT;
}

/**
 * Legt bei Bedarf einen Standard-Bereich mit vielen Plätzen an (sortOrder 0, bestehende Bereiche rutschen nach).
 * Idempotent anhand des Bereichsnamens. Spezialbereiche können danach angelegt werden.
 */
export async function ensureGeneralSignupAreasForDay(eventDayId: string): Promise<void> {
  const day = await prisma.eventDay.findUnique({
    where: { id: eventDayId },
    select: { id: true, kind: true },
  });
  if (!day) return;

  if (dayKindUsesSetupPool(day.kind)) {
    await ensureOneGeneralArea(day.id, GENERAL_SETUP_AREA_NAME, ShiftKind.SETUP);
  }
  if (dayKindUsesTeardownPool(day.kind)) {
    await ensureOneGeneralArea(day.id, GENERAL_TEARDOWN_AREA_NAME, ShiftKind.TEARDOWN);
  }
}

async function ensureOneGeneralArea(
  eventDayId: string,
  areaName: string,
  shiftKind: ShiftKind,
): Promise<void> {
  const existing = await prisma.dispositionArea.findFirst({
    where: { eventDayId, name: areaName },
    select: { id: true },
  });
  if (existing) return;

  await prisma.$transaction(async (tx) => {
    await tx.dispositionArea.updateMany({
      where: { eventDayId },
      data: { sortOrder: { increment: 1 } },
    });

    await tx.dispositionArea.create({
      data: {
        eventDayId,
        name: areaName,
        sortOrder: 0,
        tasks: {
          create: [
            {
              name: "Mithelfende (Selbstanmeldung)",
              subtitle:
                "Freie Eintragung für den allgemeinen Auf- bzw. Abbau. Spezialaufgaben können darunter als eigene Bereiche angelegt werden.",
              sortOrder: 0,
              shifts: {
                create: [
                  {
                    label: "Flexibel",
                    kind: shiftKind,
                    startTime: "08:00",
                    endTime: null,
                    sortOrder: 0,
                    slots: {
                      create: Array.from({ length: GENERAL_SLOT_COUNT }, (_, idx) => ({ index: idx })),
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    });
  });
}
