"use client";

import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { TagInput } from "@/components/TagInput";
import { inputClass, labelClass, mutedText } from "@/components/structure/styles";
import { AGE_LABELS } from "@/lib/age";

type Wish = "" | "likes" | "dislikes";
type Profile = {
  age: number | null;
  tags: string[];
  knownTags: string[];
  wishes: { stationId: string; likes: boolean }[];
  stations: { id: string; name: string; minAge: number | null }[];
  history: { station: string; count: number; last: string }[];
};

/** Alter, Tags, Stationswünsche und bisherige Einsätze einer Person. */
export function VolunteerProfileDialog({
  volunteer,
  onClose,
  onSaved,
}: {
  volunteer: { id: string; fullName: string };
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const url = `/api/volunteers/${volunteer.id}/profile`;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [age, setAge] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [wishes, setWishes] = useState<Record<string, Wish>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await fetch(url).catch(() => null);
      const data = await r?.json().catch(() => null);
      if (cancelled) return;
      if (!r?.ok || !data) {
        setError(data?.error ?? "Das Profil konnte nicht geladen werden.");
        return;
      }
      const p = data as Profile;
      setProfile(p);
      setAge(p.age === null ? "" : String(p.age));
      setTags(p.tags);
      setWishes(Object.fromEntries(p.wishes.map((w) => [w.stationId, w.likes ? "likes" : "dislikes"])));
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        age: age === "" ? null : Number(age),
        tags,
        wishes: Object.entries(wishes)
          .filter(([, w]) => w !== "")
          .map(([stationId, w]) => ({ stationId, likes: w === "likes" })),
      }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) return onSaved(data?.message ?? "Gespeichert.");
    setBusy(false);
    setError(data?.error ?? "Speichern fehlgeschlagen.");
  }

  return (
    <Modal title={`Profil von ${volunteer.fullName}`} onClose={onClose}>
      {!profile && !error && <p className={mutedText}>Lade Profil…</p>}
      <form onSubmit={save} className="space-y-5">
        {profile && (
          <>
            <div>
              <label htmlFor="profile-age" className={labelClass}>
                Alter
              </label>
              <select id="profile-age" className={inputClass} value={age} onChange={(e) => setAge(e.target.value)}>
                <option value="">Nicht bekannt</option>
                {Object.entries(AGE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <section>
              <h3 className="font-semibold">Tags</h3>
              <p className={`mb-2 mt-1 ${mutedText}`}>
                Was die Person gern macht oder gut kann. „Plan vorschlagen“ bevorzugt sie an passenden Stationen.
              </p>
              <TagInput label="Tag hinzufügen" tags={tags} known={profile.knownTags} onChange={setTags} />
            </section>
            <section>
              <h3 className="font-semibold">Stationen</h3>
              {profile.stations.length === 0 ? (
                <p className={`mt-1 ${mutedText}`}>
                  Noch keine Stationen im Katalog. Anlegen kannst du sie unter Veranstaltungen, Stationen.
                </p>
              ) : (
                <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {profile.stations.map((s) => (
                    <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3">
                      <label htmlFor={`wish-${s.id}`} className="break-words">
                        {s.name}
                        {s.minAge && <span className="text-slate-500 dark:text-slate-400"> (ab {s.minAge})</span>}
                      </label>
                      <select
                        id={`wish-${s.id}`}
                        className={inputClass}
                        value={wishes[s.id] ?? ""}
                        onChange={(e) => setWishes((w) => ({ ...w, [s.id]: e.target.value as Wish }))}
                      >
                        <option value="">Egal</option>
                        <option value="likes">Gern</option>
                        <option value="dislikes">Bitte nicht</option>
                      </select>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3 className="font-semibold">Bisherige Einsätze</h3>
              {profile.history.length === 0 ? (
                <p className={`mt-1 ${mutedText}`}>Noch keine.</p>
              ) : (
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                  {profile.history.map((h) => (
                    <li key={h.station} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">
                        {h.station}: {h.count}×
                      </span>
                      <span className="shrink-0 text-slate-500 dark:text-slate-400">
                        zuletzt {format(new Date(h.last), "d. MMM yyyy", { locale: de })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary h-10" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn-primary h-10" disabled={busy || !profile}>
            {busy ? "Wird gespeichert…" : "Speichern"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
