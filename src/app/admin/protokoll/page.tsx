import { ActivityLogTable } from "@/components/ActivityLogTable";
import { prisma } from "@/lib/prisma";

export default async function AdminActivityPage() {
  const events = await prisma.event.findMany({ orderBy: { startDate: "desc" }, select: { id: true, name: true } });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Protokoll</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Wer hat sich wann angemeldet und was geändert? Einträge werden nach einem Jahr gelöscht.
        </p>
      </div>
      <ActivityLogTable endpoint="/api/admin/activity" events={events} />
    </div>
  );
}
