"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DayDispositionKind, EventLifecycleStatus } from "@prisma/client";
import { inputClass, labelClass, mutedText, warnBox } from "@/components/structure/styles";
import { EVENT_LIFECYCLE_LABELS } from "@/lib/event-lifecycle";
import { MAX_ATTACHMENT_BYTES, type InfoMailText } from "@/lib/info-mail-text";
import type { EventPayload } from "../types";

const dayFormat = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" });

const FIELDS: { key: keyof InfoMailText; label: string; rows: number }[] = [
  { key: "organization", label: "Verein (steht oben neben dem Logo und unter dem Gruß)", rows: 1 },
  { key: "subject", label: "Betreff", rows: 1 },
  { key: "intro", label: "Einleitung", rows: 3 },
  { key: "info", label: "Infos zur Veranstaltung", rows: 9 },
  { key: "closing", label: "Schluss und Gruß", rows: 6 },
  { key: "footer", label: "Fußzeile (optional, z. B. Newsletter)", rows: 2 },
];

type Person = { id: string; name: string };
type Preview = { html: string; person: Person; attachments: string[] };

export function InfoMailForm({
  event,
  initialText,
  recipientCount,
  waiting,
}: {
  event: EventPayload;
  initialText: InfoMailText;
  recipientCount: number;
  /** Eingeteilt, aber ohne Zusage */
  waiting: string[];
}) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [planDayIds, setPlanDayIds] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "send" | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [failed, setFailed] = useState<Person[]>([]);

  const planDays = event.days.filter((d) => d.kind !== DayDispositionKind.NO_DISPO);
  const canSend = event.lifecycleStatus === EventLifecycleStatus.PLANNING_COMPLETE;
  const tooBig = files.reduce((sum, f) => sum + f.size, 0) > MAX_ATTACHMENT_BYTES;
  const personId = useRef<string | undefined>(undefined);
  /** „Andere Person“ gilt, bis eine Vorschau angekommen ist, auch wenn die Anfrage dafür abgelöst wurde. */
  const wantOther = useRef(false);
  const request = useRef<AbortController | null>(null);

  async function loadPreview() {
    // Nur die neueste Anfrage zählt, sonst könnte eine langsame ältere die Vorschau überschreiben.
    request.current?.abort();
    const { signal } = (request.current = new AbortController());
    try {
      const r = await fetch(`/api/events/${event.id}/info-mail/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          personId: personId.current,
          other: wantOther.current,
          planDayIds,
          fileNames: files.map((f) => f.name),
        }),
        signal,
      });
      const data = await r.json();
      if (!r.ok) return setPreviewError(data.error ?? "Die Vorschau konnte nicht geladen werden.");
      personId.current = data.person.id;
      wantOther.current = false;
      setPreview(data);
      setPreviewError(null);
    } catch {
      if (!signal.aborted) setPreviewError("Die Vorschau konnte nicht geladen werden.");
    }
  }

  useEffect(() => {
    if (recipientCount === 0) return;
    const timer = setTimeout(() => void loadPreview(), 400);
    return () => clearTimeout(timer);
    // Nicht bei jeder neuen Vorschau erneut laden, nur wenn sich der Inhalt ändert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, planDayIds, files, recipientCount]);

  async function save() {
    setPending("save");
    const r = await fetch(`/api/events/${event.id}/info-mail`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(text),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    setMessage(r?.ok ? { text: "Texte gespeichert." } : { text: data?.error ?? "Speichern fehlgeschlagen.", error: true });
    setPending(null);
  }

  async function send(only?: Person[]) {
    const count = only?.length ?? recipientCount;
    const people = count === 1 ? "1 Person" : `${count} Personen`;
    if (!window.confirm(`Infomail „${text.subject}“ jetzt an ${people} verschicken?`)) return;
    setPending("send");
    setMessage(null);
    const form = new FormData();
    form.set("data", JSON.stringify({ text, planDayIds, onlyIds: only?.map((p) => p.id) }));
    files.forEach((f) => form.append("files", f));
    const r = await fetch(`/api/events/${event.id}/info-mail`, { method: "POST", body: form }).catch(() => null);
    const data = await r?.json().catch(() => null);
    setPending(null);
    if (!r?.ok) return setMessage({ text: data?.error ?? "Der Versand ist fehlgeschlagen.", error: true });
    setFailed(data.failed);
    setMessage({ text: data.sent === 1 ? "1 E-Mail verschickt." : `${data.sent} E-Mails verschickt.` });
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Infomail an alle Eingeteilten</h2>
      <p className={`mt-1 ${mutedText}`}>
        Jede Person mit fester Zusage bekommt ihre eigenen Schichten, je Schicht eine Kalenderdatei und deine Infos.
        Danach wechselt der Status auf „{EVENT_LIFECYCLE_LABELS.SCHEDULES_SENT}“.
      </p>
      {!canSend && failed.length === 0 && (
        <p className={`mt-3 ${warnBox}`}>
          Aktueller Status: {EVENT_LIFECYCLE_LABELS[event.lifecycleStatus]}. Vorbereiten kannst du die Mail jederzeit,
          verschicken nur im Status „{EVENT_LIFECYCLE_LABELS.PLANNING_COMPLETE}“.
        </p>
      )}
      {waiting.length > 0 && (
        <p className={`mt-3 ${warnBox}`}>
          Ohne Zusage und deshalb ohne Infomail: {waiting.join(", ")}
        </p>
      )}

      <div className="mt-5 grid gap-8 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {FIELDS.map(({ key, label, rows }) => {
            const props = {
              id: `infomail-${key}`,
              value: text[key],
              onChange: (e: { target: { value: string } }) => setText((t) => ({ ...t, [key]: e.target.value })),
            };
            return (
              <div key={key}>
                <label htmlFor={props.id} className={labelClass}>
                  {label}
                </label>
                {rows === 1 ? (
                  <input {...props} maxLength={200} className={inputClass} />
                ) : (
                  <textarea {...props} rows={rows} className={`${inputClass} !h-auto py-2`} />
                )}
              </div>
            );
          })}
          <p className={mutedText}>
            Leerzeile = neuer Absatz, „- “ am Zeilenanfang = Aufzählung, **Wort** = fett. Links werden von selbst
            anklickbar.
          </p>

          <fieldset>
            <legend className={labelClass}>Schichtplan als PDF anhängen</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-800 dark:text-slate-200">
              {planDays.map((d) => (
                <label key={d.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={planDayIds.includes(d.id)}
                    onChange={(e) =>
                      setPlanDayIds((ids) => (e.target.checked ? [...ids, d.id] : ids.filter((id) => id !== d.id)))
                    }
                  />
                  {dayFormat.format(new Date(d.date))}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="infomail-files" className={labelClass}>
              Eigene PDF anhängen, z. B. ein Infoschreiben (zusammen höchstens 10 MB)
            </label>
            <input
              id="infomail-files"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              onChange={(e) => {
                const added = Array.from(e.target.files ?? []);
                setFiles((old) => [...old, ...added]);
                e.target.value = "";
              }}
              className="block w-full text-sm text-slate-700 dark:text-slate-300"
            />
            <ul className="mt-2 space-y-1 text-sm text-slate-800 dark:text-slate-200">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                  <span className="min-w-0 break-words">{f.name}</span>
                  <button
                    type="button"
                    className="text-red-700 underline dark:text-red-400"
                    aria-label={`${f.name} entfernen`}
                    onClick={() => setFiles((old) => old.filter((_, j) => j !== i))}
                  >
                    Entfernen
                  </button>
                </li>
              ))}
            </ul>
            {tooBig && (
              <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
                Die Anhänge sind zusammen größer als 10 MB.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-primary h-10"
              disabled={!canSend || recipientCount === 0 || tooBig || pending !== null}
              onClick={() => void send()}
            >
              {pending === "send"
                ? "Wird verschickt…"
                : recipientCount === 1
                  ? "An 1 Person verschicken"
                  : `An ${recipientCount} Personen verschicken`}
            </button>
            <button
              type="button"
              className="btn-secondary h-10"
              disabled={pending !== null}
              onClick={() => void save()}
            >
              Texte speichern
            </button>
          </div>
          {message && (
            <p
              role={message.error ? "alert" : "status"}
              className={message.error ? "text-sm text-red-700 dark:text-red-400" : mutedText}
            >
              {message.text}
            </p>
          )}
          {failed.length > 0 && (
            <div role="alert" className={warnBox}>
              <p>Nicht verschickt an: {failed.map((p) => p.name).join(", ")}</p>
              <button
                type="button"
                className="btn-secondary mt-3 h-10"
                disabled={pending !== null}
                onClick={() => void send(failed)}
              >
                Bei diesen erneut versuchen
              </button>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Vorschau</h3>
            {preview && recipientCount > 1 && (
              <button
                type="button"
                className="btn-secondary h-10"
                onClick={() => {
                  wantOther.current = true;
                  void loadPreview();
                }}
              >
                Andere Person
              </button>
            )}
          </div>
          {recipientCount === 0 && (
            <p className={`mt-2 ${mutedText}`}>Sobald jemand eine Schicht zugesagt hat, siehst du hier die Mail.</p>
          )}
          {previewError && (
            <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
              {previewError}
            </p>
          )}
          {preview && (
            <>
              <p className={`mt-1 ${mutedText}`}>
                So sieht die Mail für {preview.person.name} aus (zufällig ausgewählt).
              </p>
              <iframe
                title="Vorschau der Infomail"
                sandbox=""
                srcDoc={preview.html}
                className="mt-3 h-[46rem] w-full border border-slate-300 bg-white dark:border-slate-600"
              />
              <p className={`mt-2 break-words ${mutedText}`}>Anhänge: {preview.attachments.join(", ")}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
