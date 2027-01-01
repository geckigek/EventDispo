import { DayDispositionKind, ShiftKind } from "@prisma/client";
import { ScheduleAreas } from "@/components/ScheduleAreas";

type Volunteer = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
};

type Assignment = {
  id: string;
  volunteerId: string | null;
  note: string | null;
  status: string;
  volunteer: Volunteer | null;
};

type Slot = {
  id: string;
  index: number;
  isClosed: boolean;
  assignment: Assignment | null;
};

type Shift = {
  id: string;
  label: string;
  startTime: string;
  endTime: string | null;
  kind: ShiftKind;
  slots: Slot[];
};

type Task = {
  id: string;
  name: string;
  subtitle: string | null;
  shifts: Shift[];
};

type Area = {
  id: string;
  name: string;
  tasks: Task[];
};

export type ReadOnlyDayPayload = {
  kind: DayDispositionKind;
  setupSignupEnabled: boolean;
  teardownSignupEnabled: boolean;
  areas: Area[];
};

function ReadOnlySlot({ slot }: { slot: Slot }) {
  const a = slot.assignment;
  const name = a?.volunteer?.fullName;
  const st = a?.status;

  return (
    <div
      className={`flex min-h-[44px] min-w-0 items-center border border-dashed px-2.5 py-1.5 text-sm ${
        slot.isClosed
          ? "border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500"
          : st === "RESERVED_SELF"
            ? "border-amber-300 bg-amber-50/60 dark:border-amber-600 dark:bg-amber-950/40"
            : "border-slate-300 bg-white dark:border-slate-500 dark:bg-slate-900"
      }`}
    >
      {slot.isClosed ? (
        <span className="text-xs">geschlossen</span>
      ) : name ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-slate-900 dark:text-slate-100">{name}</span>
          {st === "RESERVED_SELF" && (
            <span className="text-[10px] font-medium text-amber-800 dark:text-amber-200">
              Selbstanmeldung (ausstehend)
            </span>
          )}
        </div>
      ) : (
        <span className="text-xs text-slate-400 dark:text-slate-500">frei</span>
      )}
    </div>
  );
}

export function SchichtplanReadOnlyGrid({ day }: { day: ReadOnlyDayPayload }) {
  if (!day.areas?.length) {
    return (
      <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        Für diesen Tag ist noch keine Struktur angelegt.
      </p>
    );
  }

  return <ScheduleAreas areas={day.areas} renderSlot={(slot) => <ReadOnlySlot slot={slot} />} />;
}
