"use client";

import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { de } from "date-fns/locale";

type Group<T> = { key: string; label: string; items: T[] };

function groupBy<T extends { startDate: string }>(events: T[], keyFormat: string, labelFormat: string): Group<T>[] {
  const groups = new Map<string, Group<T>>();
  for (const event of events) {
    const date = new Date(event.startDate);
    const key = format(date, keyFormat);
    const group = groups.get(key) ?? { key, label: format(date, labelFormat, { locale: de }), items: [] };
    groups.set(key, group);
    group.items.push(event);
  }
  return Array.from(groups.values());
}

/** Zuletzt gewählter Zustand je Jahr und Monat. Ohne Browserspeicher gelten die Vorgaben. */
function readOpen(storageKey: string): Record<string, boolean> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

/** Veranstaltungen nach Jahr und Monat des ersten Tages zum Auf- und Zuklappen, in der Reihenfolge der Liste */
export function EventGroups<T extends { id: string; startDate: string }>({
  events,
  storageKey,
  onlyFirstYearOpen,
  renderEvent,
}: {
  events: T[];
  storageKey: string;
  onlyFirstYearOpen: boolean;
  renderEvent: (event: T) => ReactNode;
}) {
  const [open, setOpen] = useState(() => readOpen(storageKey));

  function toggle(key: string, isOpen: boolean) {
    const next = { ...open, [key]: isOpen };
    setOpen(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Dann gilt der Zustand nur bis zum Verlassen der Seite.
    }
  }

  const section = (group: Group<T>, defaultOpen: boolean, heading: ReactNode, children: ReactNode) => {
    const isOpen = open[group.key] ?? defaultOpen;
    return (
      <details key={group.key} open={isOpen}>
        <summary
          className="cursor-pointer py-1 text-slate-900 dark:text-slate-100"
          onClick={(e) => {
            e.preventDefault();
            toggle(group.key, !isOpen);
          }}
        >
          {heading}{" "}
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {group.items.length === 1 ? "1 Veranstaltung" : `${group.items.length} Veranstaltungen`}
          </span>
        </summary>
        {children}
      </details>
    );
  };

  return (
    <div className="space-y-6">
      {groupBy(events, "yyyy", "yyyy").map((year, i) =>
        section(
          year,
          i === 0 || !onlyFirstYearOpen,
          <h2 className="inline text-xl font-semibold">{year.label}</h2>,
          <div className="mt-3 space-y-4 sm:pl-5">
            {groupBy(year.items, "yyyy-MM", "MMMM").map((month) =>
              section(
                month,
                true,
                <h3 className="inline text-base font-semibold">{month.label}</h3>,
                <ul className="mt-2 space-y-2">
                  {month.items.map((event) => (
                    <li key={event.id}>{renderEvent(event)}</li>
                  ))}
                </ul>,
              ),
            )}
          </div>,
        ),
      )}
    </div>
  );
}
