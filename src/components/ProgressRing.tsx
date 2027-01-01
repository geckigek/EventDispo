const R = 42;
const C = 2 * Math.PI * R;

export function ProgressRing({ value, total, label }: { value: number; total: number; label: string }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="relative h-28 w-28 shrink-0" role="img" aria-label={`${label}: ${pct} %`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="7" className="stroke-slate-100 dark:stroke-slate-700" />
        {pct > 0 && (
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            strokeWidth="7"
            strokeDasharray={`${(C * pct) / 100} ${C}`}
            className="stroke-brand-blue dark:stroke-sky-400"
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {pct} %
      </span>
    </div>
  );
}
