import { NextResponse } from "next/server";
import { AppPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAppSession } from "@/lib/api-session";
import { roleHasPermission } from "@/lib/permissions";
import { templateDaysSchema, type TemplateDay } from "@/lib/structure";

export type EventTemplateData = {
  id: string;
  name: string;
  startWeekday: number;
  lastUsedFor: string | null;
  days: TemplateDay[];
};

type Row = { id: string; name: string; startWeekday: number; lastUsedFor: string | null; days: unknown };

export function toTemplateData(row: Row): EventTemplateData {
  const { id, name, startWeekday, lastUsedFor } = row;
  return { id, name, startWeekday, lastUsedFor, days: templateDaysSchema.parse(row.days) };
}

export async function listEventTemplates(): Promise<EventTemplateData[]> {
  const rows = await prisma.eventTemplate.findMany({ orderBy: { name: "asc" } });
  return rows.map(toTemplateData);
}

/** Vorlagen gehören allen gemeinsam, die Veranstaltungen anlegen dürfen. */
export async function requireEventCreator() {
  const { user } = await getAppSession();
  if (!user) return { error: NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 }) };
  if (!(await roleHasPermission(user.role, AppPermission.EVENTS_CREATE))) {
    return { error: NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 }) };
  }
  return { user };
}
