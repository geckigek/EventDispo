"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";

type Group<T> = { key: string; label: string; items: T[] };

function groupBy<T>(items: T[], dateOf: (item: T) => string, keyFormat: string, labelFormat: string): Group<T>[] {
  const groups = new Map<string, Group<T>>();
  for (const item of items) {
    const date = parseISO(dateOf(item));
    const key = format(date, keyFormat);
    const group = groups.get(key) ?? { key, label: format(date, labelFormat, { locale: de }), items: [] };
    groups.set(key, group);
    group.items.push(item);
  }
  return Array.from(groups.values());
}

function readSaved(storageKey: string): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function parseOpen(saved: string | null): Record<string, boolean> {
  try {
    const open: unknown = JSON.parse(saved ?? "{}");
    return open && typeof open === "object" ? (open as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

const noSubscription = () => () => {};

/** Einträge nach Jahr und Monat zum Auf- und Zuklappen, in der Reihenfolge der Liste */
export function MonthGroups<T>({
  items,
  dateOf,
  storageKey,
  onlyFirstYearOpen = false,
  countLabel,
  renderItems,
}: {
  items: T[];
  /** ISO-Datum, nach dem gruppiert wird */
  dateOf: (item: T) => string;
  storageKey: string;
  onlyFirstYearOpen?: boolean;
  countLabel: (items: T[]) => string;
  renderItems: (items: T[]) => ReactNode;
}) {
  // Zuletzt gewählter Zustand je Jahr und Monat. Auf dem Server und ohne Browserspeicher gelten die Vorgaben.
  const saved = useSyncExternalStore(noSubscription, () => readSaved(storageKey), () => null);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const open = { ...parseOpen(saved), ...changes };

  function toggle(key: string, isOpen: boolean) {
    setChanges({ ...changes, [key]: isOpen });
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...open, [key]: isOpen }));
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
          <span className="text-sm text-slate-500 dark:text-slate-400">{countLabel(group.items)}</span>
        </summary>
        {children}
      </details>
    );
  };

  return (
    <div className="space-y-6">
      {groupBy(items, dateOf, "yyyy", "yyyy").map((year, i) =>
        section(
          year,
          i === 0 || !onlyFirstYearOpen,
          <h2 className="inline text-xl font-semibold">{year.label}</h2>,
          <div className="mt-3 space-y-4 sm:pl-5">
            {groupBy(year.items, dateOf, "yyyy-MM", "MMMM").map((month) =>
              section(
                month,
                true,
                <h3 className="inline text-base font-semibold">{month.label}</h3>,
                <div className="mt-2">{renderItems(month.items)}</div>,
              ),
            )}
          </div>,
        ),
      )}
    </div>
  );
}
