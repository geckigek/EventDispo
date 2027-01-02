/**
 * Übernimmt Stationswünsche: true = gern, false = bitte nicht. Eine fehlende Liste lässt die bisherigen
 * Angaben dieser Art stehen, eine vorhandene ersetzt sie.
 */
export function mergeWishes(
  current: ReadonlyMap<string, boolean>,
  likes: string[] | undefined,
  dislikes: string[] | undefined,
): Map<string, boolean> {
  const kept = Array.from(current).filter(([, like]) => (like ? likes : dislikes) === undefined);
  return new Map([
    ...kept,
    ...(likes ?? []).map((id) => [id, true] as const),
    ...(dislikes ?? []).map((id) => [id, false] as const),
  ]);
}
