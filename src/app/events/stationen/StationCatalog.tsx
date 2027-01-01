"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { TagInput } from "@/components/TagInput";
import { dangerButton, inputClass, labelClass, linkButton, mutedText } from "@/components/structure/styles";
import { MIN_AGES } from "@/lib/age";
import type { CatalogStation, UnassignedName } from "@/lib/stations";

function MinAgeSelect({ id, value, onChange }: { id: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <select
      id={id}
      className={inputClass}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    >
      <option value="">Ohne Altersgrenze</option>
      {MIN_AGES.map((a) => (
        <option key={a} value={a}>
          Ab {a}
        </option>
      ))}
    </select>
  );
}

/** Katalog der Stationen mit Altersgrenze und den Namen, unter denen sie in Schichtplänen vorkommen. */
export function StationCatalog({
  stations,
  unassigned,
  knownTags,
}: {
  stations: CatalogStation[];
  unassigned: UnassignedName[];
  knownTags: string[];
}) {
  const router = useRouter();
  const [newName, setNewName] = useState("");
  const [newMinAge, setNewMinAge] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<CatalogStation | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: string, path: string, body?: object): Promise<boolean> {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/stations${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) setError(data?.error ?? "Speichern fehlgeschlagen.");
    router.refresh();
    return !!r?.ok;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await send("POST", "", { name: newName, minAge: newMinAge })) {
      setNewName("");
      setNewMinAge(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Stationen</h1>
        <p className={`mt-1 max-w-2xl ${mutedText}`}>
          Der Katalog gilt für alle Veranstaltungen. Er legt fest, wo eine Altersgrenze gilt, und verbindet
          gleichbedeutende Namen, damit Wünsche und bisherige Einsätze zusammenpassen. Über Tags findet „Plan vorschlagen“
          Personen mit demselben Tag im Profil.
        </p>
      </header>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {unassigned.length > 0 && (
        <section className="panel" aria-labelledby="unassigned-heading">
          <h2 id="unassigned-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Noch nicht im Katalog
          </h2>
          <p className={`mt-1 ${mutedText}`}>Diese Stationen kommen in deinen Schichtplänen oder Vorlagen vor.</p>
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
            {unassigned.map((u) => (
              <li key={u.key} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words text-sm font-medium text-slate-900 dark:text-slate-100">
                  {u.label}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="btn-secondary h-10"
                    onClick={() => void send("POST", "", { name: u.label, minAge: null })}
                  >
                    Als Station anlegen
                  </button>
                  {stations.length > 0 && (
                    <select
                      aria-label={`„${u.label}“ zuordnen`}
                      disabled={busy}
                      className={`${inputClass} !w-48`}
                      value=""
                      onChange={(e) => void send("PATCH", `/${e.target.value}`, { addName: u.label })}
                    >
                      <option value="">Gehört zu …</option>
                      {stations.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="catalog-heading">
        <h2 id="catalog-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Katalog
        </h2>
        {stations.length === 0 ? (
          <p className={`panel mt-3 ${mutedText}`}>Noch keine Stationen.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {stations.map((s) => (
              <li key={s.id} className="panel flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-60">
                  <h3 className="break-words font-semibold text-slate-900 dark:text-slate-100">{s.name}</h3>
                  {s.names.length === 0 ? (
                    <p className={mutedText}>Keinem Namen aus Schichtplänen zugeordnet.</p>
                  ) : (
                    <ul className="mt-1 flex flex-wrap gap-x-4 text-sm text-slate-600 dark:text-slate-400">
                      {s.names.map((n) => (
                        <li key={n.key} className="inline-flex items-center">
                          {n.label}
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Zuordnung von „${n.label}“ lösen`}
                            title="Zuordnung lösen"
                            className={`${dangerButton} !px-1.5`}
                            onClick={() => void send("PATCH", `/${s.id}`, { removeKey: n.key })}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 max-w-sm">
                    <TagInput
                      label={`Tag für ${s.name} hinzufügen`}
                      tags={s.tags}
                      known={knownTags}
                      disabled={busy}
                      onChange={(tags) => void send("PATCH", `/${s.id}`, { tags })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-44">
                    <label htmlFor={`min-${s.id}`} className="sr-only">
                      Altersgrenze für {s.name}
                    </label>
                    <MinAgeSelect
                      id={`min-${s.id}`}
                      value={s.minAge}
                      onChange={(minAge) => void send("PATCH", `/${s.id}`, { minAge })}
                    />
                  </div>
                  <button type="button" className={linkButton} onClick={() => setRenaming({ id: s.id, name: s.name })}>
                    Umbenennen
                  </button>
                  <button type="button" className={dangerButton} onClick={() => setDeleting(s)}>
                    Löschen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={add} className="panel flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor="new-station" className={labelClass}>
            Neue Station
          </label>
          <input
            id="new-station"
            className={inputClass}
            value={newName}
            maxLength={200}
            required
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="w-44">
          <label htmlFor="new-min-age" className={labelClass}>
            Altersgrenze
          </label>
          <MinAgeSelect id="new-min-age" value={newMinAge} onChange={setNewMinAge} />
        </div>
        <button type="submit" disabled={busy} className="btn-primary h-10">
          Anlegen
        </button>
      </form>

      {renaming && (
        <Modal title="Station umbenennen" onClose={() => setRenaming(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              await send("PATCH", `/${renaming.id}`, { name: renaming.name });
              setRenaming(null);
            }}
          >
            <label htmlFor="rename-station" className={labelClass}>
              Name im Katalog, Schichtpläne bleiben unverändert
            </label>
            <input
              id="rename-station"
              className={inputClass}
              value={renaming.name}
              maxLength={200}
              required
              onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
            />
            <div className="flex justify-end gap-3">
              <button type="button" className="btn-secondary h-10" onClick={() => setRenaming(null)}>
                Abbrechen
              </button>
              <button type="submit" className="btn-primary h-10" disabled={busy}>
                Speichern
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal title="Station löschen?" onClose={() => setDeleting(null)}>
          <p>
            „{deleting.name}“ wird samt Altersgrenze und den Wünschen der Helfer aus dem Katalog entfernt. Schichtpläne
            bleiben unverändert.
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary h-10" onClick={() => setDeleting(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="h-10 bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
              onClick={() => {
                void send("DELETE", `/${deleting.id}`);
                setDeleting(null);
              }}
            >
              Löschen
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
