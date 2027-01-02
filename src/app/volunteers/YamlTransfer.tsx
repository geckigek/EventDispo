"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { mutedText, warnBox } from "@/components/structure/styles";
import type { ImportReport } from "@/lib/volunteer-transfer";
import { downloadYaml } from "./download-yaml";

type CheckedReport = ImportReport & { canCreateStations: boolean };

const people = (n: number) => (n === 1 ? "1 Person" : `${n} Personen`);

/** Export des Pools oder der Auswahl und Import mit Vorschau. */
export function YamlTransfer({
  total,
  selectedIds,
  canImport,
  onImported,
}: {
  total: number;
  selectedIds: string[];
  canImport: boolean;
  onImported: (message: string) => void;
}) {
  const [profile, setProfile] = useState(true);
  const [pending, setPending] = useState<"export" | "check" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<{ file: File; firstReport: CheckedReport } | null>(null);

  async function download() {
    setPending("export");
    setError(null);
    const today = new Date().toLocaleDateString("sv-SE");
    setError(await downloadYaml(`helfer-${today}`, { ids: selectedIds.length ? selectedIds : undefined, profile }));
    setPending(null);
  }

  async function checkFile(file: File) {
    setPending("check");
    setError(null);
    const { report, error } = await upload(file, { stations: "all" });
    setPending(null);
    if (report) setCheck({ file, firstReport: report });
    else setError(error);
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">YAML-Datei</h2>
      <p className={`mt-1 ${mutedText}`}>
        Zum Sichern, Bearbeiten oder Übertragen. Die Datei enthält persönliche Daten, gib sie nur an Berechtigte weiter.
      </p>
      <label className="mt-4 flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
        <input type="checkbox" checked={profile} onChange={(e) => setProfile(e.target.checked)} />
        Mit Profil (Alter, Tags, Stationen)
      </label>
      <button
        type="button"
        className="btn-secondary mt-3 h-10"
        disabled={pending !== null || total === 0}
        onClick={() => void download()}
      >
        {selectedIds.length ? `Auswahl exportieren (${selectedIds.length})` : "Alle exportieren"}
      </button>

      {canImport && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-700">
          <label htmlFor="yaml-file" className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Importieren
          </label>
          <input
            id="yaml-file"
            type="file"
            accept=".yaml,.yml"
            disabled={pending !== null}
            className="mt-2 block w-full text-sm text-slate-800 file:mr-3 file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200 dark:text-slate-200 dark:file:bg-slate-700 dark:file:text-slate-100 dark:hover:file:bg-slate-600"
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Zurücksetzen, damit dieselbe Datei nach einer Korrektur erneut gewählt werden kann.
              e.target.value = "";
              if (file) void checkFile(file);
            }}
          />
          <p className={`mt-2 ${mutedText}`}>Vor dem Speichern siehst du, was sich ändert.</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {check && (
        <ImportDialog
          {...check}
          onClose={() => setCheck(null)}
          onImported={(message) => {
            setCheck(null);
            onImported(message);
          }}
        />
      )}
    </section>
  );
}

/** stations: fehlende Stationen, die mit in den Katalog kommen */
async function upload(
  file: File,
  { stations, save }: { stations: string[] | "all"; save?: boolean },
): Promise<{ report: CheckedReport | null; error: string }> {
  const form = new FormData();
  form.set("file", file);
  if (save) form.set("save", "1");
  if (stations === "all") form.set("allStations", "1");
  else stations.forEach((s) => form.append("station", s));
  const r = await fetch("/api/volunteers/import-yaml", { method: "POST", body: form }).catch(() => null);
  const data = await r?.json().catch(() => null);
  return { report: r?.ok ? data : null, error: data?.error ?? "Der Import ist fehlgeschlagen." };
}

function ImportDialog({
  file,
  firstReport,
  onClose,
  onImported,
}: {
  file: File;
  firstReport: CheckedReport;
  onClose: () => void;
  onImported: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState(firstReport);
  const [stations, setStations] = useState(firstReport.createdStations);
  /** Die Vorschau passt noch nicht zur Auswahl der Stationen. */
  const [outdated, setOutdated] = useState(false);
  const latest = useRef(0);
  const { created, updated, unchanged, problems } = report;
  const { unknownStations, canCreateStations } = firstReport;
  const changes = created.length + updated.length;

  async function chooseStations(next: string[]) {
    const request = ++latest.current;
    setStations(next);
    setOutdated(true);
    setError(null);
    const result = await upload(file, { stations: next });
    if (request !== latest.current) return;
    if (!result.report) return setError(result.error);
    setReport(result.report);
    setOutdated(false);
  }

  async function save() {
    setPending(true);
    setError(null);
    const result = await upload(file, { stations, save: true });
    setPending(false);
    if (!result.report) return setError(result.error);
    const { created, updated, linked, createdStations } = result.report;
    onImported(
      `Import abgeschlossen: ${created.length} neu, ${updated.length} geändert.${
        createdStations.length ? ` Stationen angelegt: ${createdStations.length}.` : ""
      }${
        linked ? ` Mit einem Benutzerkonto verknüpft: ${linked}.` : ""
      }`,
    );
  }

  return (
    <Modal title="Import prüfen" onClose={onClose}>
      <p className="break-words">
        {file.name}: {created.length} neu, {updated.length} geändert, {unchanged} unverändert.
      </p>
      {problems.length > 0 && (
        <div className={warnBox}>
          <p className="font-semibold">Übersprungen ({problems.length}):</p>
          <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto break-words">
            {problems.map((p) => (
              <li key={p.entry}>
                {p.entry}: {p.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {unknownStations.length > 0 && canCreateStations && (
        <fieldset className={warnBox}>
          <legend className="sr-only">Fehlende Stationen anlegen</legend>
          <p className="font-semibold">
            {unknownStations.length === 1
              ? "Diese Station aus den Profilen fehlt im Katalog. Mit anlegen?"
              : "Diese Stationen aus den Profilen fehlen im Katalog. Mit anlegen?"}
          </p>
          <ul className="mt-2 space-y-1 break-words">
            {unknownStations.map((name) => (
              <li key={name}>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1 shrink-0"
                    disabled={pending}
                    checked={stations.includes(name)}
                    onChange={(e) =>
                      void chooseStations(e.target.checked ? [...stations, name] : stations.filter((s) => s !== name))
                    }
                  />
                  <span className="min-w-0">{name}</span>
                </label>
              </li>
            ))}
          </ul>
          {unknownStations.length > 1 && (
            <button
              type="button"
              className="mt-2 font-medium underline"
              disabled={pending}
              onClick={() => void chooseStations(stations.length ? [] : unknownStations)}
            >
              {stations.length ? "Keine anlegen" : "Alle anlegen"}
            </button>
          )}
          <p className="mt-2">
            Wünsche zu nicht angelegten Stationen werden ausgelassen. Altersgrenzen und Tags ergänzt du danach unter
            Veranstaltungen → Stationen.
          </p>
        </fieldset>
      )}
      {unknownStations.length > 0 && !canCreateStations && (
        <p className={`${warnBox} break-words`}>
          Diese Stationen fehlen im Katalog, Wünsche dazu werden nicht übernommen: {unknownStations.join(", ")}
        </p>
      )}
      {created.length > 0 && (
        <section>
          <h3 className="font-semibold">Neu</h3>
          <p className="mt-1 max-h-32 overflow-y-auto break-words">{created.join(", ")}</p>
        </section>
      )}
      {updated.length > 0 && (
        <section>
          <h3 className="font-semibold">Geändert</h3>
          <ul className="mt-1 max-h-48 space-y-1 overflow-y-auto break-words">
            {updated.map((u, i) => (
              <li key={i}>
                {u.name}: {u.fields.join(", ")}
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary h-10" onClick={onClose}>
          {changes ? "Abbrechen" : "Schließen"}
        </button>
        {changes > 0 && (
          <button type="button" className="btn-primary h-10" disabled={pending || outdated} onClick={() => void save()}>
            {pending ? "Wird importiert…" : `${people(changes)} importieren`}
          </button>
        )}
      </div>
    </Modal>
  );
}
