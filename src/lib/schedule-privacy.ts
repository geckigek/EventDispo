type Assignment = {
  volunteerId: string | null;
  note: string | null;
  volunteer: { id: string; fullName: string } | null;
};
type Day<A> = { areas: { tasks: { shifts: { slots: { assignment: A | null }[] }[] }[] }[] };

function slotsOf<A>(day: Day<A>) {
  return day.areas.flatMap((a) => a.tasks.flatMap((t) => t.shifts.flatMap((s) => s.slots)));
}

/**
 * Helfer erfahren nur, dass ein Platz belegt ist, nicht von wem oder ob er erst angefragt ist.
 * Alles Weitere wird schon auf dem Server entfernt, damit es auch nicht in der Antwort steht.
 */
export function hideOthersFromHelper<A extends Assignment>(day: Day<A>, myVolunteerId: string | null): void {
  for (const slot of slotsOf(day)) {
    const a = slot.assignment;
    if (!a?.volunteerId) {
      slot.assignment = null;
    } else if (a.volunteerId === myVolunteerId && a.volunteer) {
      a.note = null;
      a.volunteer = { id: a.volunteer.id, fullName: a.volunteer.fullName };
    } else {
      Object.assign(slot, { assignment: null, taken: true });
    }
  }
}
