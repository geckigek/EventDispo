type Candidate = { id: string; dislikes: boolean };
type OpenShift<C extends Candidate> = { slotCount: number; candidates: C[] };

type Rules<C extends Candidate, S extends OpenShift<C>> = {
  overlaps: (a: S, b: S) => boolean;
  /** Ist die Person zu dieser Zeit schon fest verplant oder angefragt? */
  isBusy: (id: string, shift: S) => boolean;
  /** Die passendere Person zuerst; added ist die Zahl der Schichten, die sie in diesem Vorschlag schon hat. */
  compare: (a: C, b: C, added: (id: string) => number) => number;
  /** Darf jemand eingeteilt werden, der hier nicht helfen möchte, wenn sonst niemand bleibt? */
  dislikesAsLastResort: boolean;
};

/** Verteilt Personen auf freie Plätze. Gibt zu jeder Schicht die gewählten Personen zurück. */
export function fillShifts<C extends Candidate, S extends OpenShift<C>>(
  shifts: S[],
  { overlaps, isBusy, compare, dislikesAsLastResort }: Rules<C, S>,
): string[][] {
  const open = shifts.map((shift) => ({
    shift,
    candidates: shift.candidates.filter((c) => !isBusy(c.id, shift)),
    picked: [] as string[],
  }));
  type Open = (typeof open)[number];

  const picks = new Map<string, Open[]>();
  const clashes = (id: string, o: Open) => (picks.get(id) ?? []).filter((p) => overlaps(p.shift, o.shift));
  const better = (a: C, b: C) => (compare(b, a, (id) => picks.get(id)?.length ?? 0) < 0 ? b : a);
  const hasGap = (o: Open) => o.picked.length < o.shift.slotCount;

  function add(o: Open, id: string) {
    o.picked.push(id);
    picks.set(id, [...(picks.get(id) ?? []), o]);
  }
  function remove(o: Open, id: string) {
    o.picked.splice(o.picked.indexOf(id), 1);
    picks.set(
      id,
      picks.get(id)!.filter((p) => p !== o),
    );
  }

  /** Besetzt Platz für Platz, immer zuerst die Schicht mit der knappsten Auswahl. */
  function fillDirectly(allowed: (c: C) => boolean) {
    const waiting = open.map((o) => ({ o, free: o.candidates.filter((c) => allowed(c) && !clashes(c.id, o).length) }));
    const spare = ({ o, free }: (typeof waiting)[number]) => free.length - (o.shift.slotCount - o.picked.length);
    for (;;) {
      const fillable = waiting.filter((w) => w.free.length > 0 && hasGap(w.o));
      if (fillable.length === 0) return;
      const { o, free } = fillable.reduce((x, y) => (spare(y) < spare(x) ? y : x));
      const { id } = free.reduce(better);
      add(o, id);
      for (const w of waiting) {
        if (overlaps(w.o.shift, o.shift)) w.free = w.free.filter((c) => c.id !== id);
      }
    }
  }

  /** Besetzt einen leeren Platz, indem andere Personen ihre Schicht tauschen. Kein anderer Platz wird dabei leer. */
  function fillBySwapping(gap: Open, allowed: (c: C) => boolean): boolean {
    const undo: (() => void)[] = [];
    const tried = new Set<C>();

    function place(o: Open): boolean {
      const candidates = o.candidates.filter((c) => allowed(c) && !o.picked.includes(c.id));
      const free = candidates.filter((c) => !clashes(c.id, o).length);
      if (free.length > 0) {
        const { id } = free.reduce(better);
        add(o, id);
        undo.push(() => remove(o, id));
        return true;
      }
      for (const c of candidates) {
        if (tried.has(c)) continue;
        tried.add(c);
        const start = undo.length;
        const given = clashes(c.id, o);
        for (const g of given) {
          remove(g, c.id);
          undo.push(() => add(g, c.id));
        }
        add(o, c.id);
        undo.push(() => remove(o, c.id));
        if (given.every(place)) return true;
        while (undo.length > start) undo.pop()!();
      }
      return false;
    }
    return place(gap);
  }

  const withoutDislikes = (c: C) => !c.dislikes;
  for (const allowed of dislikesAsLastResort ? [withoutDislikes, () => true] : [withoutDislikes]) {
    fillDirectly(allowed);
    for (const o of open) {
      while (hasGap(o) && fillBySwapping(o, allowed));
    }
  }
  return open.map((o) => o.picked);
}
