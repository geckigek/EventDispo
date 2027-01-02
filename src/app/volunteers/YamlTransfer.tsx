"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { mutedText, warnBox } from "@/components/structure/styles";
import type { ImportReport } from "@/lib/volunteer-transfer";
import { downloadYaml } from "./download-yaml";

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
  const [check, setCheck] = useState<{ file: File; report: ImportReport } | null>(null);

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
    const { report, error } = await upload(file, false);
    setPending(null);
    if (report) setCheck({ file, report });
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

async function upload(file: File, save: boolean): Promise<{ report: ImportReport | null; error: string }> {
  const form = new FormData();
  form.set("file", file);
  if (save) form.set("save", "1");
  const r = await fetch("/api/volunteers/import-yaml", { method: "POST", body: form }).catch(() => null);
  const data = await r?.json().catch(() => null);
  return { report: r?.ok ? data : null, error: data?.error ?? "Der Import ist fehlgeschlagen." };
}

function ImportDialog({
  file,
  report,
  onClose,
  onImported,
}: {
  file: File;
  report: ImportReport;
  onClose: () => void;
  onImported: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { created, updated, unchanged, problems, unknownStations } = report;
  const changes = created.length + updated.length;

  async function save() {
    setPending(true);
    setError(null);
    const result = await upload(file, true);
    setPending(false);
    if (!result.report) return setError(result.error);
    const { created, updated, linked } = result.report;
    onImported(
      `Import abgeschlossen: ${created.length} neu, ${updated.length} geändert.${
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
      {unknownStations.length > 0 && (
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
          <button type="button" className="btn-primary h-10" disabled={pending} onClick={() => void save()}>
            {pending ? "Wird importiert…" : `${people(changes)} importieren`}
          </button>
        )}
      </div>
    </Modal>
  );
}
