import type { PlanningInfo } from "@/lib/planning-info";
import { nameKey } from "@/lib/tags";

export type Hint = { text: string; tone: "good" | "warn" };

/** Tags der Person, die zur Station passen. */
export function matchingTags(planning: PlanningInfo, taskId: string, volunteerId: string): string[] {
  const wanted = planning.tagsByTask[taskId] ?? [];
  return planning.people[volunteerId]?.tags.filter((t) => wanted.includes(nameKey(t))) ?? [];
}

/** Was bei dieser Person für oder gegen die Station spricht. */
export function personHints(planning: PlanningInfo | null, taskId: string, volunteerId: string): Hint[] {
  if (!planning) return [];
  const tags = matchingTags(planning, taskId, volunteerId);
  const tagHints: Hint[] = tags.length > 0 ? [{ text: `Tag: ${tags.join(", ")}`, tone: "good" }] : [];
  const station = planning.stationByTask[taskId];
  if (!station) return tagHints;
  const p = planning.people[volunteerId];
  const hints: Hint[] = [];
  if (station.minAge) {
    if (p?.age == null) hints.push({ text: "Alter nicht bekannt", tone: "warn" });
    else if (p.age < station.minAge) hints.push({ text: `erst ab ${station.minAge} Jahren`, tone: "warn" });
  }
  if (p?.dislikes.includes(station.id)) hints.push({ text: "möchte hier nicht", tone: "warn" });
  if (p?.likes.includes(station.id)) hints.push({ text: "gern hier", tone: "good" });
  hints.push(...tagHints);
  const served = p?.served[station.id];
  if (served) hints.push({ text: `schon ${served}× hier`, tone: "good" });
  return hints;
}
