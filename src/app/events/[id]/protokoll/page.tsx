import { ActivityLogTable } from "@/components/ActivityLogTable";
import { requireEventPlanner } from "@/lib/event-subpage-data";

export default async function EventActivityPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  await requireEventPlanner(id);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Protokoll</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Wer hat wann welche Schicht angefragt, zu- oder abgesagt und was wurde am Plan geändert?
        </p>
      </div>
      <ActivityLogTable endpoint={`/api/events/${id}/activity`} />
    </div>
  );
}
