import { ProgressRing } from "@/components/ProgressRing";
import type { Staffing } from "@/lib/staffing";

const textCls = "text-sm text-slate-600 dark:text-slate-400";
const headingCls = "text-sm font-semibold text-slate-900 dark:text-slate-100";

/** Verplante und bestätigte Plätze als Ringe */
export function StaffingRings({ staffing, className }: { staffing: Staffing; className: string }) {
  const { total, planned, confirmed } = staffing;
  return (
    <div className={className}>
      <div className="flex items-center gap-6">
        <ProgressRing value={planned} total={total} label="Plätze verplant" />
        <div>
          <h3 className={headingCls}>Verplant</h3>
          <p className={`mt-1 ${textCls}`}>
            {planned} von {total} Plätzen
          </p>
          <p className={textCls}>{total - planned} noch offen</p>
        </div>
      </div>
      <div className="flex items-center gap-6">
        <ProgressRing value={confirmed} total={total} label="Plätze bestätigt" />
        <div>
          <h3 className={headingCls}>Bestätigt</h3>
          <p className={`mt-1 ${textCls}`}>
            {confirmed} von {total} Plätzen
          </p>
        </div>
      </div>
    </div>
  );
}
