"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { de } from "date-fns/locale";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import type { NotificationList } from "@/lib/notifications";

const CHANGED = "eventdispo:notifications";
const POLL_MS = 60_000;

/** Nach einer Aktion aufrufen, die offene Aufgaben verändert: aktualisiert die Glocke sofort. */
export function refreshNotifications() {
  window.dispatchEvent(new Event(CHANGED));
}

export function useNotifications(enabled: boolean, pathname: string) {
  const [list, setList] = useState<NotificationList | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/notifications", { credentials: "include" }).catch(() => null);
    if (r?.ok) setList(await r.json());
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(onVisible, POLL_MS);
    window.addEventListener(CHANGED, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, load, pathname]);

  /** Zähler sofort senken; die Markierung in der geöffneten Liste bleibt bis zum nächsten Laden sichtbar. */
  const markRead = useCallback(async () => {
    setList((l) => l && { ...l, unread: l.todos.length });
    await fetch("/api/notifications", { method: "PATCH", credentials: "include" }).catch(() => null);
  }, []);

  return { list: enabled ? list : null, markRead };
}

export function NotificationBell({
  unread,
  open,
  onClick,
  className,
}: {
  unread: number;
  open: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      data-notification-bell
      aria-label={unread > 0 ? `Benachrichtigungen, ${unread} offen` : "Benachrichtigungen"}
      aria-expanded={open}
      aria-haspopup="dialog"
      title="Benachrichtigungen"
      onClick={onClick}
      className={`relative p-2 ${className}`}
    >
      <Icon name="bell" className="h-5 w-5" />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute right-0 top-0 min-w-[18px] rounded-full bg-brand-yellow px-1 text-center text-[11px] font-bold leading-[18px] text-brand-ink"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );
}

const KIND_ICON: Record<NotificationList["news"][number]["kind"], IconName> = {
  SHIFT_CONFIRMED: "check",
  HELPER_ACCEPTED: "check",
  SHIFT_REJECTED: "close",
  HELPER_DECLINED: "close",
  SHIFT_DROPPED: "alert",
};

export function NotificationPanel({ list, onClose }: { list: NotificationList | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      // Die Glocke schließt selbst; sonst ginge das Fenster gleich wieder auf.
      if (!ref.current?.contains(t) && !t.closest("[data-notification-bell]")) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const rowClass = "flex gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/60";
  const headingClass = "px-4 pb-1 pt-4 text-sm font-semibold text-slate-900 dark:text-slate-100";

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Benachrichtigungen"
      tabIndex={-1}
      className="fixed inset-x-3 top-16 z-[60] max-h-[calc(100dvh-5rem)] overflow-y-auto border border-slate-300 bg-white text-sm shadow-xl outline-none dark:border-slate-600 dark:bg-slate-800 sm:left-auto sm:w-96 lg:left-[15.5rem] lg:right-auto lg:top-3"
    >
      {!list ? (
        <p className="p-4 text-slate-600 dark:text-slate-400">Lade Benachrichtigungen…</p>
      ) : list.todos.length + list.news.length === 0 ? (
        <p className="p-4 text-slate-600 dark:text-slate-400">
          Keine Benachrichtigungen. Hier siehst du neue Schichtanfragen, Zusagen und Absagen.
        </p>
      ) : (
        <>
          {list.todos.length > 0 && (
            <section>
              <h2 className={headingClass}>Zu erledigen</h2>
              <ul>
                {list.todos.map((t) => (
                  <li key={t.id}>
                    <Link href={t.href} onClick={onClose} className={rowClass}>
                      <Icon name="calendar" className="mt-0.5 h-[18px] w-[18px] text-brand-blue dark:text-sky-400" />
                      <span className="min-w-0 break-words">
                        <span className="block font-medium text-slate-900 dark:text-slate-100">{t.title}</span>
                        <span className="block text-slate-600 dark:text-slate-400">{t.text}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {list.news.length > 0 && (
            <section>
              <h2 className={headingClass}>Neuigkeiten</h2>
              <ul>
                {list.news.map((n) => (
                  <li key={n.id}>
                    <Link href={n.href} onClick={onClose} className={rowClass}>
                      <Icon name={KIND_ICON[n.kind]} className="mt-0.5 h-[18px] w-[18px] text-slate-600 dark:text-slate-300" />
                      <span className="min-w-0 flex-1 break-words">
                        <span className={`block text-slate-900 dark:text-slate-100 ${n.read ? "" : "font-semibold"}`}>
                          {n.title}
                        </span>
                        <span className="block whitespace-pre-line text-slate-600 dark:text-slate-400">{n.text}</span>
                        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                          {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: de })}
                        </span>
                      </span>
                      {!n.read && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-blue dark:bg-sky-400">
                          <span className="sr-only">Neu</span>
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
