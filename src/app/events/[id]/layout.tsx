import Link from "next/link";
import { loadEventNavContext } from "@/lib/event-subpage-data";
import { EventSubNav } from "./EventSubNav";

export default async function EventSectionLayout({
  children,
  params: paramsPromise,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const params = await paramsPromise;
  const { eventName, canPlan } = await loadEventNavContext(params.id);

  return (
    <div>
      <p className="flex min-w-0 items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Link href="/events" className="hover:text-slate-900 hover:underline dark:hover:text-slate-100">
          Veranstaltungen
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate font-medium text-slate-900 dark:text-slate-100">{eventName}</span>
      </p>
      <div className="mb-8 mt-3">
        <EventSubNav eventId={params.id} canPlan={canPlan} />
      </div>
      {children}
    </div>
  );
}
