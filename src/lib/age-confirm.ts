type Result = { ok: boolean; data: Record<string, unknown> };

/**
 * Sendet JSON. Ist das Alter für eine Station nicht bekannt, entscheidet die Planung per Rückfrage,
 * ob es trotzdem weitergeht. Bei „Abbrechen“ ist data.cancelled gesetzt.
 */
export async function sendWithAgeConfirm(url: string, method: "POST" | "PATCH", body: object): Promise<Result> {
  const send = async (payload: object) => {
    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    return { ok: r.ok, data: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  const first = await send(body);
  if (!first.data.confirmAge) return first;
  if (!window.confirm(String(first.data.error))) return { ok: false, data: { cancelled: true } };
  return send({ ...body, ageConfirmed: true });
}
