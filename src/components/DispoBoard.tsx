"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { AssignmentStatus, DayDispositionKind, ShiftKind } from "@prisma/client";
import { ConfirmShiftDialog } from "@/components/ConfirmShiftDialog";
import { OpenRequestsDialog } from "@/components/OpenRequestsDialog";
import { PlanSuggestionDialog } from "@/components/PlanSuggestionDialog";
import { ScheduleAreas } from "@/components/ScheduleAreas";
import { sendWithAgeConfirm } from "@/lib/age-confirm";
import { windowCoversShift, windowLabel } from "@/lib/availability";
import { personHints, type Hint } from "@/lib/person-hints";
import type { ProposalInfo } from "@/lib/plan-proposal";
import type { PlanningInfo } from "@/lib/planning-info";
import { shiftDisplayLabel } from "@/lib/shift-display";
import { isShiftOpenForSelfSignup } from "@/lib/self-signup-policy";
import { assignmentReservesShiftTime, shiftTimesOverlap } from "@/lib/shift-time-overlap";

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
  inviteSentAt?: string | null;
};

type Slot = {
  id: string;
  index: number;
  isClosed: boolean;
  /** Nur für Helfer: von jemand anderem belegt oder angefragt, ohne Angabe von wem */
  taken?: boolean;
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

type DayPayload = {
  date: string;
  kind: DayDispositionKind;
  setupSignupEnabled: boolean;
  teardownSignupEnabled: boolean;
  areas: Area[];
};
type RosterEntry = { volunteer: Volunteer };
type AskedPerson = { id: string; name: string };

/** Von Helfern ausgewählte, noch nicht angefragte Schicht */
export type SelectedShift = {
  slotId: string;
  eventDayId: string;
  startTime: string;
  endTime: string | null;
  label: string;
};

const PICKER_MAX_RESULTS = 3;

function findSlotPlace(day: DayPayload, slotId: string): { task: Task; shift: Shift } | null {
  for (const area of day.areas) {
    for (const task of area.tasks) {
      for (const shift of task.shifts) {
        if (shift.slots.some((slot) => slot.id === slotId)) return { task, shift };
      }
    }
  }
  return null;
}

function volunteerHasOverlappingAssignmentOnDay(
  day: DayPayload,
  excludeSlotId: string,
  targetShift: { startTime: string; endTime: string | null },
  volunteerId: string,
): boolean {
  for (const area of day.areas) {
    for (const task of area.tasks) {
      for (const shift of task.shifts) {
        for (const slot of shift.slots) {
          if (slot.id === excludeSlotId) continue;
          const a = slot.assignment;
          if (!a?.volunteerId || a.volunteerId !== volunteerId) continue;
          if (!assignmentReservesShiftTime(a.status)) continue;
          if (shiftTimesOverlap(targetShift.startTime, targetShift.endTime, shift.startTime, shift.endTime)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function slotIsFree(day: DayPayload, slotId: string): boolean {
  const slot = findSlotPlace(day, slotId)?.shift.slots.find((s) => s.id === slotId);
  return !!slot && !slot.isClosed && !slot.assignment?.volunteerId;
}

function rosterMatchesQuery(v: Volunteer, q: string): boolean {
  // Jedes Wort muss vorkommen, damit auch „Nachname Vorname“ gefunden wird.
  const words = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const text = [v.fullName, v.email, v.phone, v.phone?.replace(/\D/g, "")].join(" ").toLowerCase();
  return words.length > 0 && words.every((w) => text.includes(w));
}

function AssignmentSlot({
  slot,
  declinedNames,
  asked,
  canWrite,
  onClear,
  allowSlotSelfSignup,
  myVolunteerId,
  isSelected,
  onToggleSelect,
  onRespond,
  selfSignupOverlapBlocked,
  onSendShiftRequest,
  shiftRequestPending,
  unsentCount,
  onConfirm,
  onDecide,
  deciding,
  onRequestAssign,
}: {
  slot: Slot;
  declinedNames: string[];
  /** Mehrere Personen sind um diesen freien Platz gefragt */
  asked: AskedPerson[];
  canWrite: boolean;
  onClear: () => void;
  allowSlotSelfSignup: boolean;
  myVolunteerId: string | null;
  isSelected: boolean;
  onToggleSelect: () => void;
  onRespond: (decision: "accept" | "decline") => void;
  selfSignupOverlapBlocked?: boolean;
  onSendShiftRequest?: () => void;
  shiftRequestPending?: boolean;
  /** Noch nicht angefragte Schichten dieser Person in der ganzen Veranstaltung */
  unsentCount: number;
  /** Mündliche Zusage eintragen */
  onConfirm: () => void;
  /** Über die Anfrage auf diesem Platz entscheiden; fehlt ohne offene Anfrage */
  onDecide?: (approve: boolean) => void;
  deciding: boolean;
  onRequestAssign: (slotId: string, clientX: number, clientY: number) => void;
}) {
  const a = slot.assignment;
  const name = a?.volunteer?.fullName;
  const st = a?.status;
  const isMine = !canWrite && !!myVolunteerId && a?.volunteerId === myVolunteerId;
  const isMineReserved = a?.volunteerId === myVolunteerId && st === "RESERVED_SELF";
  const inviteSent = !!a?.inviteSentAt;
  const isDraftWithVolunteer = st === AssignmentStatus.DRAFT && !!name;

  const slotMinOuter = "min-h-[48px] sm:min-h-[52px]";
  const slotInnerMin = "min-h-[32px] sm:min-h-[36px]";

  const shellTone = (() => {
    if (slot.isClosed) {
      return "border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-500";
    }
    if (slot.taken) {
      return "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/50";
    }
    if (isMineReserved || st === "RESERVED_SELF") {
      return "border-amber-300 bg-amber-50/60 dark:border-amber-600 dark:bg-amber-950/45";
    }
    if (!name && asked.length > 0) {
      return "border-amber-500/70 bg-brand-yellow/35 dark:border-amber-500 dark:bg-amber-950/50";
    }
    if (!name) {
      return "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800/90";
    }
    if (st === AssignmentStatus.CONFIRMED) {
      return "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800/90";
    }
    if (isDraftWithVolunteer && inviteSent) {
      return "border-amber-500/70 bg-brand-yellow/35 dark:border-amber-500 dark:bg-amber-950/50";
    }
    if (isDraftWithVolunteer) {
      return "border-slate-400 bg-slate-200 text-slate-900 dark:border-slate-500 dark:bg-slate-600/95 dark:text-slate-100";
    }
    return "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800/90";
  })();

  function onSlotSurfaceClick(e: ReactMouseEvent) {
    if (!canWrite || slot.isClosed) return;
    const t = e.target as HTMLElement;
    if (t.closest("button")) return;
    onRequestAssign(slot.id, e.clientX, e.clientY);
  }

  return (
    <div
      role={canWrite && !slot.isClosed ? "button" : undefined}
      tabIndex={canWrite && !slot.isClosed ? 0 : undefined}
      onClick={onSlotSurfaceClick}
      onKeyDown={(e: ReactKeyboardEvent) => {
        if (!canWrite || slot.isClosed || e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          onRequestAssign(slot.id, r.left + r.width / 2, r.bottom);
        }
      }}
      className={`relative box-border flex h-full w-full max-w-full min-w-0 flex-col rounded border border-dashed p-1 text-[11px] leading-tight sm:p-1.5 sm:text-xs ${slotMinOuter} ${shellTone} ${
        canWrite && !slot.isClosed ? "cursor-pointer hover:border-brand-blue/80 dark:hover:border-sky-500/80" : ""
      }`}
    >
      {slot.isClosed ? (
        <span
          className={`flex flex-1 items-center justify-center text-center text-[10px] dark:text-slate-400 sm:text-xs ${slotInnerMin}`}
        >
          geschlossen
        </span>
      ) : slot.taken ? (
        <span
          className={`flex flex-1 items-center justify-center text-center text-xs font-semibold text-red-800 dark:text-red-200 ${slotInnerMin}`}
        >
          Belegt
        </span>
      ) : name ? (
        <div
          className={`flex w-full min-w-0 flex-1 flex-col justify-center gap-1 px-5 py-0.5 ${slotInnerMin}`}
        >
          {canWrite && (
            <button
              type="button"
              onClick={onClear}
              className="absolute right-0.5 top-0.5 z-10 px-1 text-xs leading-none text-red-600 hover:underline dark:text-red-400"
              aria-label="Zuweisung entfernen"
            >
              ×
            </button>
          )}
          <span className="block w-full break-words text-center leading-tight text-slate-900 dark:text-slate-100">
            {name}
          </span>
          {st === AssignmentStatus.CONFIRMED && (
            <span className="block w-full text-center text-[9px] font-medium text-emerald-800 dark:text-emerald-200 sm:text-[10px]">
              Zugesagt
            </span>
          )}
          {isDraftWithVolunteer && inviteSent && (
            <span className="block w-full text-center text-[9px] font-medium text-amber-900 dark:text-amber-100 sm:text-[10px]">
              Angefragt
            </span>
          )}
          {canWrite && isDraftWithVolunteer && !inviteSent && onSendShiftRequest && (
            <button
              type="button"
              disabled={shiftRequestPending}
              onClick={(e) => {
                e.stopPropagation();
                onSendShiftRequest();
              }}
              className="mx-auto mt-0.5 rounded border border-slate-500 bg-white px-2 py-0.5 text-[9px] font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-400 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:text-[10px]"
            >
              {shiftRequestPending
                ? "Senden…"
                : unsentCount > 1
                  ? `Anfrage senden (${unsentCount} Schichten)`
                  : "Anfrage senden"}
            </button>
          )}
          {canWrite && isDraftWithVolunteer && (
            <button
              type="button"
              onClick={onConfirm}
              className="mx-auto rounded border border-emerald-700 bg-white px-2 py-0.5 text-[9px] font-semibold text-emerald-800 shadow-sm hover:bg-emerald-50 dark:border-emerald-500 dark:bg-slate-800 dark:text-emerald-200 dark:hover:bg-slate-700 sm:text-[10px]"
            >
              Zusage eintragen
            </button>
          )}
          {st === "RESERVED_SELF" && (
            <span className="block w-full text-center text-[9px] font-medium leading-snug text-amber-800 dark:text-amber-200 sm:text-[10px]">
              {isMineReserved ? "Warte auf Freigabe durch Planung" : "Möchte hier helfen"}
            </span>
          )}
          {canWrite && st === "RESERVED_SELF" && onDecide && (
            <span className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                disabled={deciding}
                aria-label={`Anfrage von ${name} zusagen`}
                onClick={() => onDecide(true)}
                className="bg-brand-blue px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0047d6] disabled:opacity-50"
              >
                Zusagen
              </button>
              <button
                type="button"
                disabled={deciding}
                aria-label={`Anfrage von ${name} ablehnen`}
                onClick={() => {
                  if (confirm(`Anfrage von ${name} ablehnen? Die Person bekommt eine E-Mail.`)) onDecide(false);
                }}
                className="border border-slate-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                Ablehnen
              </button>
            </span>
          )}
          {isMine && isDraftWithVolunteer && inviteSent && (
            <button
              type="button"
              onClick={() => onRespond("accept")}
              className="mx-auto bg-brand-blue px-3 py-1 text-xs font-semibold text-white hover:bg-[#0047d6]"
            >
              Zusagen
            </button>
          )}
          {isMine && (isMineReserved || st === AssignmentStatus.CONFIRMED || (isDraftWithVolunteer && inviteSent)) && (
            <button
              type="button"
              onClick={() => onRespond("decline")}
              className="mx-auto px-2 py-1 text-xs font-medium text-red-700 underline dark:text-red-300"
            >
              {isMineReserved ? "Anfrage zurückziehen" : "Absagen"}
            </button>
          )}
        </div>
      ) : (
        <div
          className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 ${slotInnerMin}`}
        >
          <span className="text-[10px] text-slate-500 dark:text-slate-300">
            {canWrite ? "Klicken zum Zuweisen" : isSelected ? "ausgewählt" : "frei"}
          </span>
          {asked.length > 0 && (
            <span className="w-full break-words text-center text-[10px] text-amber-900 dark:text-amber-100">
              <span className="block font-semibold">
                {asked.length === 1 ? "1 Person angefragt" : `${asked.length} Personen angefragt`}
              </span>
              {asked.map((p) => p.name).join(", ")}
            </span>
          )}
          {declinedNames.length > 0 && (
            <span className="w-full break-words text-center text-[10px] font-medium text-red-700 dark:text-red-300">
              Abgesagt: {declinedNames.join(", ")}
            </span>
          )}
          {!canWrite &&
            allowSlotSelfSignup &&
            myVolunteerId &&
            !selfSignupOverlapBlocked && (
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={onToggleSelect}
                className={`px-3 py-1 text-xs font-semibold ${
                  isSelected
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "bg-brand-blue text-white hover:bg-[#0047d6]"
                }`}
              >
                {isSelected ? "Abwählen" : "Auswählen"}
              </button>
            )}
          {!canWrite && allowSlotSelfSignup && myVolunteerId && selfSignupOverlapBlocked && (
            <span className="text-center text-[9px] text-amber-800 dark:text-amber-200">
              Überschneidet sich mit deiner Schicht
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function AssignPickerPopover({
  open,
  anchor,
  search,
  onSearchChange,
  results,
  hintsFor,
  assignedIds,
  onPick,
  asked,
  onAskSeveral,
  onClose,
}: {
  open: boolean;
  anchor: { x: number; y: number } | null;
  search: string;
  onSearchChange: (v: string) => void;
  /** Ohne Suchbegriff: Personen, die für diese Zeit Hilfe angeboten haben */
  results: Volunteer[];
  hintsFor: (volunteerId: string) => Hint[];
  assignedIds: Set<string>;
  onPick: (volunteerId: string) => void;
  /** Schon um diesen Platz gefragt */
  asked: AskedPerson[];
  /** Mehrere Personen per E-Mail fragen; true, wenn es geklappt hat. Fehlt, wenn das gerade nicht möglich ist. */
  onAskSeveral?: (volunteerIds: string[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [several, setSeveral] = useState(false);
  const [chosen, setChosen] = useState<Volunteer[]>([]);
  const [sending, setSending] = useState(false);
  const askedIds = new Set(asked.map((p) => p.id));
  const enough = chosen.length > 0 && chosen.length + asked.length >= 2;

  function toggle(v: Volunteer) {
    setChosen((list) => (list.some((c) => c.id === v.id) ? list.filter((c) => c.id !== v.id) : [...list, v]));
    onSearchChange("");
    inputRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: globalThis.MouseEvent) {
      const el = panelRef.current;
      if (el && !el.contains(e.target as Node)) onClose();
    }
    function onEsc(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined" || !anchor) return null;

  const w = several ? 320 : 280;
  const left = Math.max(8, Math.min(anchor.x, window.innerWidth - w - 8));
  const top = Math.max(8, Math.min(anchor.y + 6, window.innerHeight - (several ? 480 : 380)));

  return createPortal(
    <div
      ref={panelRef}
      className="fixed z-[100] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-600 dark:bg-slate-900"
      style={{ left, top, width: w }}
      role="dialog"
      aria-label={several ? "Mehrere Personen fragen" : "Person zuweisen"}
    >
      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
        {several ? "Mehrere Personen fragen" : "Person suchen"}
      </div>
      {several && (
        <>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Alle bekommen eine E-Mail. Die erste Zusage bekommt den Platz.
          </p>
          {chosen.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Ausgewählt">
              {chosen.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => toggle(v)}
                    aria-label={`${v.fullName} entfernen`}
                    className="bg-slate-900 px-2 py-1 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900"
                  >
                    {v.fullName} ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <input
        ref={inputRef}
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Name, E-Mail …"
        className="mt-2 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        autoComplete="off"
      />
      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
        {!search.trim() && results.length > 0 ? "Können zu dieser Zeit:" : `Max. ${PICKER_MAX_RESULTS} Treffer`}
      </p>
      <ul className="mt-2 max-h-40 overflow-y-auto">
        {results.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              disabled={several && askedIds.has(v.id)}
              aria-pressed={several ? chosen.some((c) => c.id === v.id) : undefined}
              onClick={() => (several ? toggle(v) : onPick(v.id))}
              className="mb-1 w-full rounded-md border border-slate-200 px-2 disabled:opacity-60 aria-pressed:border-brand-blue aria-pressed:bg-brand-blue/10 py-1.5 text-left text-sm hover:border-brand-blue dark:border-slate-600 dark:hover:border-sky-500"
            >
              <span className="font-medium text-slate-900 dark:text-slate-100">{v.fullName}</span>
              {askedIds.has(v.id) && (
                <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-300">(schon gefragt)</span>
              )}
              {assignedIds.has(v.id) && (
                <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-300">(schon eingeplant)</span>
              )}
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{v.email}</span>
              {hintsFor(v.id).map((h) => (
                <span
                  key={h.text}
                  className={`mr-2 text-xs font-medium ${
                    h.tone === "good" ? "text-emerald-700 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"
                  }`}
                >
                  {h.text}
                </span>
              ))}
            </button>
          </li>
        ))}
      </ul>
      {search.trim() && results.length === 0 && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Keine Treffer.</p>
      )}
      {!search.trim() && results.length === 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Suchbegriff eingeben.</p>}
      {onAskSeveral && !several && (
        <button
          type="button"
          onClick={() => {
            setSeveral(true);
            inputRef.current?.focus();
          }}
          className="btn-secondary mt-3 w-full"
        >
          {asked.length > 0 ? "Weitere Personen fragen" : "Mehrere Personen fragen"}
        </button>
      )}
      {onAskSeveral && several && (
        <button
          type="button"
          disabled={!enough || sending}
          onClick={async () => {
            setSending(true);
            if (!(await onAskSeveral(chosen.map((v) => v.id)))) setSending(false);
          }}
          className="btn-primary mt-3 w-full"
        >
          {sending
            ? "Wird gesendet…"
            : enough
              ? chosen.length === 1
                ? "1 weitere Person anfragen"
                : `${chosen.length} Personen anfragen`
              : "Mindestens zwei Personen wählen"}
        </button>
      )}
    </div>,
    document.body,
  );
}

export function DispoBoard({
  eventId,
  eventDayId,
  canWrite,
  allowSelfSignup = false,
  myVolunteerId = null,
  areaIdFilter = null,
  selectedShifts = [],
  onToggleShift,
  onChanged,
  reloadKey = 0,
  requestIdBySlot = {},
  onDecide,
  deciding = false,
}: {
  eventId: string;
  eventDayId: string;
  canWrite: boolean;
  allowSelfSignup?: boolean;
  myVolunteerId?: string | null;
  areaIdFilter?: string | null;
  selectedShifts?: SelectedShift[];
  onToggleShift?: (shift: SelectedShift) => void;
  /** Nach Zu- oder Absage der eigenen Schicht */
  onChanged?: () => void;
  /** Ändern lädt das Raster neu, ohne dass die Seite springt */
  reloadKey?: number;
  /** Offene Anfragen von Helfern, nur für die Planung */
  requestIdBySlot?: Record<string, string>;
  onDecide?: (requestId: string, approve: boolean) => void;
  deciding?: boolean;
}) {
  const [day, setDay] = useState<DayPayload | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [declinedBySlot, setDeclinedBySlot] = useState<Record<string, string[]>>({});
  const [askedBySlot, setAskedBySlot] = useState<Record<string, AskedPerson[]>>({});
  const [shiftRequestSlotId, setShiftRequestSlotId] = useState<string | null>(null);
  const [unsentByVolunteer, setUnsentByVolunteer] = useState<Record<string, number>>({});
  const [planning, setPlanning] = useState<PlanningInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pickerSlotId, setPickerSlotId] = useState<string | null>(null);
  const [pickerAnchor, setPickerAnchor] = useState<{ x: number; y: number } | null>(null);
  const [assignSearch, setAssignSearch] = useState("");
  const [confirming, setConfirming] = useState<{ slotId: string; volunteer: Volunteer; shift: string } | null>(null);
  const [suggesting, setSuggesting] = useState<"rules" | "proposal" | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [proposal, setProposal] = useState<Omit<ProposalInfo, "createdAt"> | null>(null);
  const [planMsg, setPlanMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/events/${eventId}/dispo?eventDayId=${eventDayId}`, { credentials: "include" });
    if (!r.ok) {
      setDay(null);
      setRoster([]);
      setLoading(false);
      return;
    }
    const data = await r.json();
    setDay(data.day);
    setRoster(data.roster ?? []);
    setDeclinedBySlot(data.declinedBySlot ?? {});
    setAskedBySlot(data.askedBySlot ?? {});
    setUnsentByVolunteer(data.unsentByVolunteer ?? {});
    setPlanning(data.planning ?? null);
    setProposal(data.proposal ?? null);
    setLoading(false);
  }, [eventId, eventDayId]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const assignedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!day?.areas) return ids;
    for (const area of day.areas) {
      for (const task of area.tasks) {
        for (const shift of task.shifts) {
          for (const slot of shift.slots) {
            const vid = slot.assignment?.volunteerId;
            if (vid) ids.add(vid);
          }
        }
      }
    }
    return ids;
  }, [day]);

  const pickerPlace = useMemo(
    () => (day && pickerSlotId ? findSlotPlace(day, pickerSlotId) : null),
    [day, pickerSlotId],
  );

  const pickerResults = useMemo(() => {
    const volunteers = roster.map((r) => r.volunteer);
    if (assignSearch.trim()) {
      return volunteers.filter((v) => rosterMatchesQuery(v, assignSearch)).slice(0, PICKER_MAX_RESULTS);
    }
    if (!day || !pickerSlotId || !pickerPlace) return [];
    const { shift } = pickerPlace;
    const available = new Set(
      planning?.availability.filter((a) => windowCoversShift(a, shift)).map((a) => a.volunteerId),
    );
    return volunteers.filter(
      (v) => available.has(v.id) && !volunteerHasOverlappingAssignmentOnDay(day, pickerSlotId, shift, v.id),
    );
  }, [roster, assignSearch, day, pickerSlotId, pickerPlace, planning]);

  const visibleAreas = useMemo(() => {
    if (!day?.areas?.length) return [];
    if (areaIdFilter == null || areaIdFilter === "") return day.areas;
    const want = String(areaIdFilter);
    return day.areas.filter((a) => String(a.id) === want);
  }, [day, areaIdFilter]);

  const hasFreeSlots = visibleAreas.some((a) =>
    a.tasks.some((t) => t.shifts.some((s) => s.slots.some((slot) => !slot.isClosed && !slot.assignment?.volunteerId))),
  );

  const notAsked = new Set(
    visibleAreas
      .flatMap((a) => a.tasks.flatMap((t) => t.shifts.flatMap((s) => s.slots.map((slot) => slot.assignment))))
      .flatMap((a) => (a?.volunteerId && a.status === AssignmentStatus.DRAFT && !a.inviteSentAt ? [a.volunteerId] : [])),
  ).size;

  const closePicker = useCallback(() => {
    setPickerSlotId(null);
    setPickerAnchor(null);
    setAssignSearch("");
  }, []);

  const assign = useCallback(
    async (slotId: string, volunteerId: string | null) => {
      if (volunteerId && day) {
        const shift = findSlotPlace(day, slotId)?.shift;
        if (
          shift &&
          volunteerHasOverlappingAssignmentOnDay(day, slotId, shift, volunteerId)
        ) {
          alert(
            "Diese Person ist zu dieser Zeit bereits einer anderen Schicht auf diesem Tag zugeordnet (Zeitüberschneidung).",
          );
          return;
        }
      }
      const { ok, data } = await sendWithAgeConfirm(`/api/slots/${slotId}/assignment`, "PATCH", { volunteerId });
      if (data.cancelled) return;
      if (!ok) {
        alert(data.error ?? "Zuweisung fehlgeschlagen.");
        return;
      }
      closePicker();
      await load();
    },
    [day, load, closePicker],
  );

  const respond = useCallback(
    async (slotId: string, decision: "accept" | "decline") => {
      if (decision === "decline" && !confirm("Möchtest du diese Schicht wirklich abgeben?")) return;
      const r = await fetch(`/api/slots/${slotId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ decision }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) alert((data as { error?: string }).error ?? "Speichern fehlgeschlagen.");
      await load();
      onChanged?.();
    },
    [load, onChanged],
  );

  const sendShiftRequest = useCallback(
    async (slotId: string) => {
      setShiftRequestSlotId(slotId);
      try {
        const r = await fetch(`/api/slots/${slotId}/send-shift-request`, {
          method: "POST",
          credentials: "include",
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          alert((data as { error?: string }).error ?? "E-Mail konnte nicht gesendet werden.");
          return;
        }
        if ((data as { emailSkipped?: boolean }).emailSkipped) {
          alert(
            "Hinweis: SMTP ist nicht konfiguriert – es wurde keine E-Mail verschickt. Der Platz wird trotzdem als „Angefragt“ markiert.",
          );
        }
        await load();
      } finally {
        setShiftRequestSlotId(null);
      }
    },
    [load],
  );

  async function askSeveral(slotId: string, volunteerIds: string[]): Promise<boolean> {
    const { ok, data } = await sendWithAgeConfirm(`/api/slots/${slotId}/ask-several`, "POST", { volunteerIds }).catch(
      () => ({ ok: false, data: { error: "Server nicht erreichbar. Bitte versuche es erneut." } as Record<string, unknown> }),
    );
    if (data.cancelled) return false;
    if (!ok) {
      alert(data.error ?? "Anfrage fehlgeschlagen.");
      return false;
    }
    const failed = data.failed as string[];
    setPlanMsg(
      [
        data.asked === 1 ? "1 Person angefragt." : `${data.asked} Personen angefragt.`,
        "Die erste Zusage bekommt den Platz.",
        data.emailSkipped ? "Achtung: SMTP ist nicht eingerichtet, es wurde keine E-Mail verschickt." : "",
        failed.length > 0 ? `Nicht verschickt an: ${failed.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    closePicker();
    await load();
    return true;
  }

  async function discardProposal(proposalId: string) {
    if (!confirm("Vorschlag der KI verwerfen?")) return;
    const query = new URLSearchParams({ eventDayId, proposalId });
    const r = await fetch(`/api/events/${eventId}/plan-suggestion?${query}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) alert("Verwerfen fehlgeschlagen.");
    await load();
  }

  function openAssignPicker(slotId: string, clientX: number, clientY: number) {
    setPickerSlotId(slotId);
    setPickerAnchor({ x: clientX, y: clientY });
    setAssignSearch("");
  }

  function handlePickVolunteer(volunteerId: string) {
    if (!pickerSlotId) return;
    void assign(pickerSlotId, volunteerId);
  }

  if (loading) {
    return <p className="text-slate-600 dark:text-slate-400">Lade Disposition…</p>;
  }

  if (!day || !day.areas?.length) {
    return (
      <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/35 dark:text-amber-100">
        Für diesen Tag ist noch keine Struktur angelegt. Speichere die Tageseinstellungen (Art Aufbau/Abbau legt ggf. eine
        allgemeine Liste an) oder pflege die Disposition unter Einstellungen.
      </p>
    );
  }

  if (areaIdFilter != null && areaIdFilter !== "" && visibleAreas.length === 0) {
    return (
      <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900/50 dark:text-slate-300">
        Für den gewählten Bereich gibt es auf diesem Tag keine Schichten. Wähle einen anderen Bereich oder{" "}
        <strong className="font-medium">Alle Bereiche</strong>.
      </p>
    );
  }

  const isPast = day.date.slice(0, 10) < new Intl.DateTimeFormat("sv-SE").format(new Date());

  return (
    <div className="mt-2 min-h-[min(70vh,720px)] w-full">
      {confirming && (
        <ConfirmShiftDialog
          {...confirming}
          canMail={!isPast}
          onClose={() => setConfirming(null)}
          onSaved={() => {
            setConfirming(null);
            void load();
          }}
        />
      )}
      {suggesting && (
        <PlanSuggestionDialog
          eventId={eventId}
          eventDayId={eventDayId}
          areaId={suggesting === "rules" ? areaIdFilter || null : null}
          fromProposal={suggesting === "proposal"}
          onClose={() => setSuggesting(null)}
          onSaved={(message) => {
            setSuggesting(null);
            setPlanMsg(message);
            void load();
          }}
        />
      )}
      {requesting && (
        <OpenRequestsDialog
          eventId={eventId}
          eventDayId={eventDayId}
          areaId={areaIdFilter || null}
          onClose={() => {
            setRequesting(false);
            void load();
          }}
          onSent={(message) => {
            setRequesting(false);
            setPlanMsg(message);
            void load();
          }}
        />
      )}
      <AssignPickerPopover
        key={pickerSlotId}
        open={pickerSlotId != null}
        anchor={pickerAnchor}
        search={assignSearch}
        onSearchChange={setAssignSearch}
        results={pickerResults}
        hintsFor={(id) => (pickerPlace ? personHints(planning, pickerPlace.task.id, id) : [])}
        assignedIds={assignedIds}
        onPick={handlePickVolunteer}
        asked={askedBySlot[pickerSlotId ?? ""] ?? []}
        onAskSeveral={pickerSlotId && !isPast && slotIsFree(day, pickerSlotId) ? (ids) => askSeveral(pickerSlotId, ids) : undefined}
        onClose={closePicker}
      />

      {canWrite && !isPast && hasFreeSlots && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            className="btn-primary h-10"
            onClick={() => {
              setPlanMsg(null);
              setSuggesting("rules");
            }}
          >
            Plan vorschlagen
          </button>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sucht passende Personen für die freien Plätze. Du entscheidest, was übernommen wird.
          </p>
        </div>
      )}
      {canWrite && !isPast && notAsked > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            className="btn-secondary h-10"
            onClick={() => {
              setPlanMsg(null);
              setRequesting(true);
            }}
          >
            Alle Anfragen verschicken
          </button>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {notAsked === 1 ? "1 Person ist" : `${notAsked} Personen sind`} eingeteilt, aber noch nicht angefragt.
          </p>
        </div>
      )}
      {canWrite && !isPast && proposal && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-brand-blue/40 bg-brand-blue/5 p-4 text-sm text-slate-900 dark:border-sky-700 dark:bg-sky-950/40 dark:text-slate-100">
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="break-words font-semibold">
              Vorschlag von {proposal.source}: {proposal.count === 1 ? "1 Platz" : `${proposal.count} Plätze`}
            </h2>
            {proposal.note && <p className="mt-1 break-words">{proposal.note}</p>}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-primary h-10"
              onClick={() => {
                setPlanMsg(null);
                setSuggesting("proposal");
              }}
            >
              Prüfen
            </button>
            <button type="button" className="btn-secondary h-10" onClick={() => void discardProposal(proposal.id)}>
              Verwerfen
            </button>
          </div>
        </section>
      )}
      {planMsg && (
        <p role="status" className="sticky top-16 z-20 mb-6 border border-slate-300 bg-slate-100 dark:border-slate-600 lg:top-4 px-4 py-3 text-sm text-slate-800 dark:bg-slate-700 dark:text-slate-100">
          {planMsg}
        </p>
      )}

      {planning && planning.availability.length > 0 && (
        <section className="mb-6 border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
          <h2 className="font-semibold">Haben abgesagt, hätten an diesem Tag aber Zeit</h2>
          <ul className="mt-2 space-y-1">
            {planning.availability.map((a) => (
              <li key={a.volunteerId} className="break-words">
                <strong className="font-medium">{a.name}</strong>: {windowLabel(a)}
                {a.note && `, „${a.note}“`}
                {assignedIds.has(a.volunteerId) && " (schon eingeplant)"}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ScheduleAreas
        areas={visibleAreas}
        renderSlot={(sl, sh, task, area) => {
          const isSelected = selectedShifts.some((s) => s.slotId === sl.id);
          const selfSignupOverlap =
            !!myVolunteerId &&
            !isSelected &&
            (volunteerHasOverlappingAssignmentOnDay(day, sl.id, sh, myVolunteerId) ||
              selectedShifts.some(
                (s) =>
                  s.eventDayId === eventDayId &&
                  shiftTimesOverlap(s.startTime, s.endTime, sh.startTime, sh.endTime),
              ));
          return (
            <AssignmentSlot
              slot={sl}
              declinedNames={declinedBySlot[sl.id] ?? []}
              asked={askedBySlot[sl.id] ?? []}
              canWrite={canWrite}
              onClear={() => void assign(sl.id, null)}
              allowSlotSelfSignup={
                allowSelfSignup &&
                isShiftOpenForSelfSignup(day.kind, day.setupSignupEnabled, day.teardownSignupEnabled, sh.kind)
              }
              myVolunteerId={myVolunteerId}
              isSelected={isSelected}
              onToggleSelect={() =>
                onToggleShift?.({
                  slotId: sl.id,
                  eventDayId,
                  startTime: sh.startTime,
                  endTime: sh.endTime,
                  label: [area.name, task.name, shiftDisplayLabel(sh.label)].filter(Boolean).join(" · "),
                })
              }
              onRespond={(decision) => void respond(sl.id, decision)}
              unsentCount={unsentByVolunteer[sl.assignment?.volunteerId ?? ""] ?? 0}
              selfSignupOverlapBlocked={selfSignupOverlap}
              onSendShiftRequest={() => void sendShiftRequest(sl.id)}
              shiftRequestPending={shiftRequestSlotId === sl.id}
              onConfirm={() => {
                const volunteer = sl.assignment?.volunteer;
                if (!volunteer) return;
                const label = [area.name, task.name, shiftDisplayLabel(sh.label)].filter(Boolean).join(" · ");
                setConfirming({ slotId: sl.id, volunteer, shift: `${sh.startTime}–${sh.endTime || "Ende"}, ${label}` });
              }}
              onDecide={
                onDecide && requestIdBySlot[sl.id]
                  ? (approve) => onDecide(requestIdBySlot[sl.id], approve)
                  : undefined
              }
              deciding={deciding}
              onRequestAssign={openAssignPicker}
            />
          );
        }}
      />
    </div>
  );
}
