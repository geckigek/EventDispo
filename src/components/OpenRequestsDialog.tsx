"use client";

import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { mutedText } from "@/components/structure/styles";
import type { OpenRequests, SendResult } from "@/lib/open-requests";

const count = (n: number) => (n === 1 ? "1 Anfrage" : `${n} Anfragen`);

/** Zeigt, wer angefragt wird, und verschickt erst nach Bestätigung. */
export function OpenRequestsDialog({
  eventId,
  eventDayId,
  areaId,
  onClose,
  onSent,
}: {
  eventId: string;
  eventDayId: string;
  areaId: string | null;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [open, setOpen] = useState<OpenRequests | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const query = new URLSearchParams({ eventDayId, ...(areaId ? { areaId } : {}) });
    const r = await fetch(`/api/events/${eventId}/open-requests?${query}`).catch(() => null);
    const data = await r?.json().catch(() => null);
    return r?.ok && data ? (data as OpenRequests) : null;
  }, [eventId, eventDayId, areaId]);

  useEffect(() => {
    let cancelled = false;
    void load().then((data) => {
      if (cancelled) return;
      setOpen(data);
      if (!data) setError("Die Liste konnte nicht geladen werden.");
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const ready = open?.people.filter((p) => !p.blocked).length ?? 0;

  async function send() {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/events/${eventId}/open-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventDayId, areaId, code: open!.code }),
    }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok || !data) {
      if (data?.changed) setOpen((await load()) ?? open);
      setBusy(false);
      setError(data?.error ?? "Server nicht erreichbar. Schau im Schichtplan nach, wer schon angefragt ist.");
      return;
    }
    const { sent, failed } = data as SendResult;
    onSent(
      [
        `${count(sent)} verschickt.`,
        failed.length > 0 ? `Nicht verschickt an: ${failed.map((f) => f.name).join(", ")}. ${failed[0].reason}` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }

  return (
    <Modal title="Alle Anfragen verschicken" onClose={onClose} wide>
      {!open && !error && <p className={mutedText}>Liste wird geladen…</p>}
      {open?.people.length === 0 && <p>Alle Eingeteilten sind schon angefragt.</p>}
      {open && open.people.length > 0 && (
        <>
          <p>
            Jede Person bekommt eine E-Mail mit allen Schichten, für die sie bei dieser Veranstaltung noch nicht
            angefragt ist, und kann jede einzeln zu- oder absagen.
          </p>
          <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {open.people.map((p) => (
              <li key={p.id} className="break-words py-3">
                <p className="font-semibold">{p.name}</p>
                {p.shifts.map((s) => (
                  <p key={s.slotId} className={mutedText}>
                    {s.text}
                  </p>
                ))}
                {p.blocked && (
                  <p className="text-amber-800 dark:text-amber-300">Wird nicht angefragt: {p.blocked}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {open && !open.mailReady && (
        <p className="text-amber-800 dark:text-amber-300">
          Der E-Mail-Versand ist noch nicht eingerichtet. Das macht ein Administrator unter Administration, SMTP.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap justify-end gap-2 bg-white px-6 py-4 dark:bg-slate-800">
        <button type="button" className="btn-secondary h-10" onClick={onClose}>
          {open && ready === 0 ? "Schließen" : "Abbrechen"}
        </button>
        {ready > 0 && (
          <button
            type="button"
            className="btn-primary h-10"
            disabled={busy || !open?.mailReady}
            onClick={() => void send()}
          >
            {busy ? "Wird verschickt…" : `${count(ready)} verschicken`}
          </button>
        )}
      </div>
    </Modal>
  );
}
