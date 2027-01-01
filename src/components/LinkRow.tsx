import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";

/** Listenzeile mit Symbol, Titel, Beschreibung und Pfeil. */
export function LinkRow({
  href,
  icon,
  title,
  description,
  badge,
}: {
  href: string;
  icon: IconName;
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 border sm:gap-4 border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-500 dark:hover:bg-slate-700/60"
    >
      <Icon name={icon} className="h-5 w-5 text-slate-700 dark:text-slate-300" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
        {description && (
          <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">{description}</span>
        )}
      </span>
      {badge}
      <Icon
        name="arrow"
        className="h-5 w-5 text-slate-900 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-slate-100"
      />
    </Link>
  );
}
