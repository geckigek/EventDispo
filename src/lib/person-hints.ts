import type { PlanningInfo } from "@/lib/planning-info";

export type Hint = { text: string; tone: "good" | "warn" };

/** Was bei dieser Person für oder gegen die Station spricht. */
export function personHints(planning: PlanningInfo | null, taskId: string, volunteerId: string): Hint[] {
  const station = planning?.stationByTask[taskId];
  if (!station) return [];
  const p = planning.people[volunteerId];
  const hints: Hint[] = [];
  if (station.minAge) {
    if (p?.age == null) hints.push({ text: "Alter nicht bekannt", tone: "warn" });
    else if (p.age < station.minAge) hints.push({ text: `erst ab ${station.minAge} Jahren`, tone: "warn" });
  }
  if (p?.dislikes.includes(station.id)) hints.push({ text: "möchte hier nicht", tone: "warn" });
  if (p?.likes.includes(station.id)) hints.push({ text: "gern hier", tone: "good" });
  const served = p?.served[station.id];
  if (served) hints.push({ text: `schon ${served}× hier`, tone: "good" });
  return hints;
}
