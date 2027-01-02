import Link from "next/link";
import { redirect } from "next/navigation";
import { MyShiftList } from "@/components/MyShiftList";
import { getAppSession } from "@/lib/api-session";
import { loadOwnVolunteerId } from "@/lib/dispo-session";
import { loadMyShifts } from "@/lib/my-shifts";

export default async function MyShiftsPage() {
  const { user } = await getAppSession();
  if (!user) redirect("/login");
  const [volunteerId, shifts] = await Promise.all([loadOwnVolunteerId(user), loadMyShifts(user.userId)]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Meine Schichten</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Deine kommenden Schichten und offene Anfragen, nach Jahr und Monat.
        </p>
      </div>
      <div className="panel">
        {shifts.length > 0 ? (
          <MyShiftList shifts={shifts} />
        ) : !volunteerId ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Dein Konto ist noch keinem Helfer-Eintrag zugeordnet. Bitte wende dich an die Planung.
          </p>
        ) : (
          <div className="text-sm text-slate-600 dark:text-slate-400">
            <p>Du hast gerade keine kommenden Schichten.</p>
            <Link href="/events" className="btn-primary mt-4">
              Freie Schichten suchen
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
