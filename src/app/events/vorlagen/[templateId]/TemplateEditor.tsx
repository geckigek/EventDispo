"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StructureEditor, type SaveResult } from "@/components/structure/StructureEditor";
import { inputClass, labelClass, mutedText } from "@/components/structure/styles";
import type { EventTemplateData } from "@/lib/event-templates";
import type { StructureArea } from "@/lib/structure";
import { WEEKDAYS } from "@/lib/weekdays";

export function TemplateEditor({ template }: { template: EventTemplateData }) {
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [savedName, setSavedName] = useState(template.name);
  const [nameError, setNameError] = useState<string | null>(null);

  async function patch(body: object): Promise<string | null> {
    const r = await fetch(`/api/event-templates/${template.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (r?.ok) {
      router.refresh();
      return null;
    }
    const data = await r?.json().catch(() => null);
    return data?.error ?? "Speichern fehlgeschlagen.";
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    const next = name.trim();
    const error = await patch({ name: next });
    setNameError(error);
    if (!error) {
      setName(next);
      setSavedName(next);
    }
  }

  async function save(days: StructureArea[][]): Promise<SaveResult> {
    const error = await patch({ days });
    return error ? { ok: false, error } : { ok: true, days, message: "Vorlage gespeichert." };
  }

  return (
    <div className="space-y-6">
      <div>
        <p className={mutedText}>
          <Link href="/events/vorlagen" className="hover:underline">
            Vorlagen
          </Link>{" "}
          / {savedName}
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Vorlage bearbeiten
        </h1>
        <p className={`mt-1 ${mutedText}`}>Änderungen gelten nur für künftig angelegte Veranstaltungen.</p>
      </div>
      <form onSubmit={rename} className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <label htmlFor="template-name" className={labelClass}>
            Name
          </label>
          <input
            id="template-name"
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>
        <button type="submit" className="btn-secondary h-10" disabled={!name.trim() || name.trim() === savedName}>
          Umbenennen
        </button>
        {nameError && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {nameError}
          </p>
        )}
      </form>
      <StructureEditor
        days={template.days.map((d, i) => ({
          title: `Tag ${i + 1} (${WEEKDAYS[(template.startWeekday + i) % 7]})`,
          kind: d.kind,
          areas: d.areas,
        }))}
        onSave={save}
      />
    </div>
  );
}
