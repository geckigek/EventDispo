import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getAppSession } from "@/lib/api-session";
import { getSiteBranding } from "@/lib/branding";

/** Dekorativer Beispielplan: Spalten 1–12 entsprechen 10 bis 22 Uhr. */
const PLAN: { area: string; shifts: { from: number; to: number; className: string }[] }[] = [
  { area: "Aufbau", shifts: [{ from: 1, to: 4, className: "bg-brand-yellow" }] },
  {
    area: "Küche",
    shifts: [
      { from: 2, to: 7, className: "bg-white" },
      { from: 7, to: 11, className: "bg-white/40" },
    ],
  },
  {
    area: "Ausschank",
    shifts: [
      { from: 3, to: 6, className: "bg-white/40" },
      { from: 6, to: 10, className: "bg-brand-yellow" },
      { from: 10, to: 13, className: "bg-white" },
    ],
  },
  {
    area: "Kasse",
    shifts: [
      { from: 3, to: 8, className: "bg-white" },
      { from: 8, to: 12, className: "bg-brand-yellow" },
    ],
  },
  { area: "Abbau", shifts: [{ from: 10, to: 13, className: "bg-white/40" }] },
];

function ShiftPlanMotif() {
  return (
    <div aria-hidden className="max-w-2xl text-sm">
      <div className="ml-24 flex justify-between text-xs tabular-nums text-white/80">
        {["10", "13", "16", "19", "22"].map((h) => (
          <span key={h}>{h}:00</span>
        ))}
      </div>
      <div className="mt-3 border-b border-white/25">
        {PLAN.map((row) => (
          <div key={row.area} className="flex items-center border-t border-white/25 py-2.5">
            <span className="w-24 shrink-0 font-medium">{row.area}</span>
            <div className="grid h-8 flex-1 grid-cols-12 gap-x-1">
              {row.shifts.map((s) => (
                <span key={s.from} className={s.className} style={{ gridColumn: `${s.from} / ${s.to}` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ weiter?: string | string[] }> }) {
  const { weiter } = await searchParams;
  // Nur zur eigenen Zustimmungsseite, sonst ließe sich die Anmeldung für fremde Ziele missbrauchen.
  const next = typeof weiter === "string" && weiter.startsWith("/oauth/authorize?") ? weiter : "/dashboard";
  const session = await getAppSession();
  if (session.user) redirect(next);

  const { menuLogoPath } = await getSiteBranding();

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section className="hidden flex-col justify-between gap-12 bg-brand-blue p-12 text-white lg:flex xl:p-16">
        <p className="text-lg font-semibold tracking-tight">EventDispo</p>
        <ShiftPlanMotif />
        <p className="max-w-lg text-balance text-4xl font-semibold leading-tight tracking-tight">
          Schichtplanung für eure Veranstaltungen
        </p>
      </section>

      <main className="relative flex items-center justify-center px-6 py-16">
        <ThemeToggle className="absolute right-4 top-4 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white" />
        <div className="w-full max-w-sm">
          {menuLogoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={menuLogoPath} alt="Logo" className="h-24 w-auto max-w-[220px] object-contain object-left dark:bg-white dark:p-1.5" />
          ) : (
            <p className="text-lg font-semibold tracking-tight lg:hidden">EventDispo</p>
          )}
          <h1 className="mt-8 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Anmelden</h1>
          <LoginForm next={next} />
          {process.env.NODE_ENV === "development" && (
            <p className="mt-8 text-xs text-slate-500 dark:text-slate-400">
              Nur in der Entwicklung sichtbar: admin@example.com / admin123
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
