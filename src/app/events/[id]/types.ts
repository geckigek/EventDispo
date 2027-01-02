import type { DayDispositionKind, EventLifecycleStatus } from "@prisma/client";

export type DayRow = {
  id: string;
  date: string;
  kind: DayDispositionKind;
  note: string | null;
  showDispositionGrid: boolean;
  setupSignupEnabled: boolean;
  teardownSignupEnabled: boolean;
};

export type EventPayload = {
  id: string;
  name: string;
  description: string | null;
  startDate: string;
  endDate: string;
  lifecycleStatus: EventLifecycleStatus;
  schedulePublishedAt: string | null;
  /** Nur für Planer: öffentlicher Schichtplan-Link */
  scheduleShareToken?: string | null;
  days: DayRow[];
};

export type RosterVol = { id: string; firstName: string; lastName: string; email: string };
export type PendingSu = {
  shiftSlotId: string; id: string; volunteerId: string; volunteerName: string; volunteerEmail: string; summary: string };
