"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { inputClass, labelClass, mutedText, warnBox } from "@/components/structure/styles";
import { LOCATION_MAX_LENGTH } from "@/lib/event-location";
import type { EventTemplateData } from "@/lib/event-templates";
import { DAY_KIND_LABELS, daysLabel, structureSummary, type StructureDay } from "@/lib/structure";
import { WEEKDAYS } from "@/lib/weekdays";

type Source = "template" | "event" | "empty";
type EventOption = { id: string; name: string; startDate: string; location: string | null };
type PreviewDay = Pick<StructureDay, "kind" | "areas">;

const utcDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dayFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function NewEventForm({
  templates,
  events,
  initialTemplateId,
}: {
  templates: EventTemplateData[];
  events: EventOption[];
  initialTemplateId?: string;
}) {
  const router = useRouter();
  const [source, setSource] = useState<Source>(templates.length > 0 ? "template" : "empty");
  const [templateId, setTemplateId] = useState(initialTemplateId ?? templates[0]?.id ?? "");
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [eventDays, setEventDays] = useState<{ id: string; days: PreviewDay[] } | null>(null);
  /** null = Vorschlag aus Vorlage und Jahr */
  const [ownName, setOwnName] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  /** null = Ort der früheren Veranstaltung */
  const [ownLocation, setOwnLocation] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (source !== "event" || !eventId) return;
    let active = true;
    fetch(`/api/events/${eventId}/structure`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => active && setEventDays({ id: eventId, days: d.days }))
      .catch(() => active && setError("Die Veranstaltung konnte nicht geladen werden."));
    return () => {
      active = false;
    };
  }, [source, eventId]);

  const template = source === "template" ? templates.find((t) => t.id === templateId) : undefined;
  const sourceEvent = source === "event" ? events.find((e) => e.id === eventId) : undefined;
  const days: PreviewDay[] = template?.days ?? (sourceEvent && eventDays?.id === eventId ? eventDays.days : []);

  const start = startDate ? utcDate(startDate) : null;
  const usualWeekday = template?.startWeekday ?? (sourceEvent && utcDate(sourceEvent.startDate).getUTCDay());
  const otherWeekday = start && usualWeekday !== undefined && start.getUTCDay() !== usualWeekday;

  const baseName = template?.name ?? sourceEvent?.name.replace(/\s*\b\d{4}$/, "");
  const name = ownName ?? (baseName ? `${baseName}${startDate ? ` ${startDate.slice(0, 4)}` : ""}` : "");

  const location = ownLocation ?? sourceEvent?.location ?? "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const from =
        source === "empty" ? { endDate } : { from: source === "template" ? { templateId } : { eventId } };
      const r = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description || null, location, startDate, ...from }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.status === 401) return router.push("/login");
      if (!r.ok) return setError(data.error ?? "Speichern fehlgeschlagen");
      router.push(`/events/${data.event.id}`);
    } catch {
      setError("Speichern fehlgeschlagen");
    } finally {
      setPending(false);
    }
  }

  const option = (value: Source, title: string, text: string) => (
    <label
      className={`flex cursor-pointer gap-3 border px-4 py-3 text-sm ${
        source === value
          ? "border-brand-blue bg-brand-blue/10 dark:border-sky-400"
          : "border-slate-400 dark:border-slate-500"
      }`}
    >
      <input
        type="radio"
        name="source"
        className="mt-1"
        checked={source === value}
        onChange={() => {
          setSource(value);
          setError(null);
        }}
      />
      <span>
        <span className="block font-semibold text-slate-900 dark:text-slate-100">{title}</span>
        <span className="text-slate-600 dark:text-slate-400">{text}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Neue Veranstaltung</h1>

      <div className="panel space-y-5">
        <fieldset className="space-y-2">
          <legend className={labelClass}>Womit möchtest du beginnen?</legend>
          {templates.length > 0 && option("template", "Mit einer Vorlage", "Für alles, was sich jedes Jahr wiederholt.")}
          {events.length > 0 &&
            option("event", "Wie eine frühere Veranstaltung", "Kopiert Tage und Struktur, aber keine Helfer.")}
          {option("empty", "Leer", "Du legst Tage und Stationen danach selbst an.")}
        </fieldset>

        {source === "template" && (
          <div>
            <label htmlFor="template" className={labelClass}>
              Vorlage
            </label>
            <select id="template" value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={inputClass}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({daysLabel(t.days.length)}, {structureSummary(t.days.flatMap((d) => d.areas))})
                </option>
              ))}
            </select>
          </div>
        )}
        {source === "event" && (
          <div>
            <label htmlFor="source-event" className={labelClass}>
              Veranstaltung
            </label>
            <select id="source-event" value={eventId} onChange={(e) => setEventId(e.target.value)} className={inputClass}>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({dayFormat.format(utcDate(e.startDate))})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className={source === "empty" ? "sm:col-span-2" : ""}>
            <label htmlFor="name" className={labelClass}>
              Name
            </label>
            <input
              id="name"
              required
              value={name}
              onChange={(e) => setOwnName(e.target.value)}
              placeholder="z. B. Sommerfest 2027"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="start" className={labelClass}>
              Erster Tag
            </label>
            <input
              id="start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={inputClass}
            />
          </div>
          {source === "empty" && (
            <div>
              <label htmlFor="end" className={labelClass}>
                Letzter Tag
              </label>
              <input
                id="end"
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputClass}
              />
            </div>
          )}
        </div>
        <div>
          <label htmlFor="location" className={labelClass}>
            Ort (optional)
          </label>
          <input
            id="location"
            value={location}
            maxLength={LOCATION_MAX_LENGTH}
            onChange={(e) => setOwnLocation(e.target.value)}
            placeholder="z. B. Gemeindehalle, Hauptstraße 1, 12345 Musterstadt"
            className={inputClass}
          />
          <p className={`mt-1 ${mutedText}`}>Steht in der Infomail und in den Kalenderdateien der Helfer.</p>
        </div>
        <div>
          <label htmlFor="desc" className={labelClass}>
            Beschreibung (optional)
          </label>
          <textarea
            id="desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className={`${inputClass} !h-auto py-2`}
          />
        </div>
        {otherWeekday && (
          <p className={warnBox}>
            Sonst beginnt diese Veranstaltung an einem {WEEKDAYS[usualWeekday]}, du hast einen{" "}
            {WEEKDAYS[start.getUTCDay()]} gewählt.
          </p>
        )}
      </div>

      {source !== "empty" && days.length > 0 && (
        <section className="panel">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Das wird angelegt</h2>
          <ul className="mt-3 divide-y divide-slate-200 text-sm dark:divide-slate-700">
            {days.map((d, i) => {
              const tasks = d.areas.flatMap((a) => a.tasks.map((t) => t.name));
              return (
                <li key={i} className="grid gap-x-4 py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <strong className="text-slate-900 dark:text-slate-100">
                    {start ? dayFormat.format(new Date(start.getTime() + i * 86_400_000)) : `Tag ${i + 1}`}
                  </strong>
                  <span>
                    {DAY_KIND_LABELS[d.kind]}
                    {tasks.length > 0
                      ? `: ${structureSummary(d.areas)} (${tasks.join(", ")})`
                      : d.kind === "NO_DISPO"
                        ? ""
                        : ", noch ohne Stationen"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={`mt-3 ${mutedText}`}>
            Helfer, Zusagen und Freigabe werden nicht übernommen. Danach kannst du alles ändern, ohne dass sich das
            Original ändert.
          </p>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary h-11">
        {pending ? "Speichern…" : "Veranstaltung anlegen"}
      </button>
    </form>
  );
}
