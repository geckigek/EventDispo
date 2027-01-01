import { DayDispositionKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  GENERAL_SETUP_AREA_NAME,
  GENERAL_TEARDOWN_AREA_NAME,
  dayKindUsesSetupPool,
  dayKindUsesTeardownPool,
} from "@/lib/general-signup-layout";

export type GeneralSignupEntry = {
  volunteerName: string;
  email: string;
  status: string;
  detail: string;
};

export type GeneralSignupDayBlock = {
  dayId: string;
  dateIso: string;
  kind: DayDispositionKind;
  sections: { title: string; entries: GeneralSignupEntry[]; missingArea: boolean }[];
};

function collectEntries(area: {
  tasks: {
    name: string;
    shifts: { label: string; slots: { index: number; assignment: { status: string; volunteer: { fullName: string; email: string } | null } | null }[] }[];
  }[];
}): GeneralSignupEntry[] {
  const entries: GeneralSignupEntry[] = [];
  for (const task of area.tasks) {
    for (const shift of task.shifts) {
      for (const slot of shift.slots) {
        const a = slot.assignment;
        const v = a?.volunteer;
        if (!a || !v) continue;
        entries.push({
          volunteerName: v.fullName,
          email: v.email,
          status: a.status,
          detail: `${task.name} · ${shift.label} · Platz ${slot.index + 1}`,
        });
      }
    }
  }
  entries.sort((x, y) => x.volunteerName.localeCompare(y.volunteerName, "de"));
  return entries;
}

export async function loadGeneralSignupOverviewForEvent(eventId: string): Promise<GeneralSignupDayBlock[]> {
  const days = await prisma.eventDay.findMany({
    where: {
      eventId,
      kind: {
        in: [
          DayDispositionKind.SETUP,
          DayDispositionKind.TEARDOWN,
          DayDispositionKind.SETUP_AND_EVENT,
          DayDispositionKind.TEARDOWN_AND_EVENT,
        ],
      },
    },
    orderBy: { date: "asc" },
    include: {
      areas: {
        where: {
          name: { in: [GENERAL_SETUP_AREA_NAME, GENERAL_TEARDOWN_AREA_NAME] },
        },
        orderBy: { sortOrder: "asc" },
        include: {
          tasks: {
            orderBy: { sortOrder: "asc" },
            include: {
              shifts: {
                orderBy: { sortOrder: "asc" },
                include: {
                  slots: {
                    orderBy: { index: "asc" },
                    include: {
                      assignment: { include: { volunteer: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const blocks: GeneralSignupDayBlock[] = [];

  for (const day of days) {
    const sections: GeneralSignupDayBlock["sections"] = [];

    if (dayKindUsesSetupPool(day.kind)) {
      const area = day.areas.find((a) => a.name === GENERAL_SETUP_AREA_NAME);
      sections.push({
        title: GENERAL_SETUP_AREA_NAME,
        entries: area ? collectEntries(area) : [],
        missingArea: !area,
      });
    }

    if (dayKindUsesTeardownPool(day.kind)) {
      const area = day.areas.find((a) => a.name === GENERAL_TEARDOWN_AREA_NAME);
      sections.push({
        title: GENERAL_TEARDOWN_AREA_NAME,
        entries: area ? collectEntries(area) : [],
        missingArea: !area,
      });
    }

    if (sections.length > 0) {
      blocks.push({
        dayId: day.id,
        dateIso: day.date.toISOString(),
        kind: day.kind,
        sections,
      });
    }
  }

  return blocks;
}
