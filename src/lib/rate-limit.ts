/**
 * Zählt Versuche in Zeitfenstern von 15 Minuten. Der Stand liegt im Arbeitsspeicher,
 * weil die Anwendung in einem einzigen Prozess läuft.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10_000;

type Entry = { count: number; resetAt: number };
export type Limit = { key: string; max: number };

// Über globalThis, weil Next.js Module pro Route getrennt laden kann.
const store = globalThis as unknown as { rateLimits?: Map<string, Entry> };
const entries = (store.rateLimits ??= new Map());

function activeEntry(key: string, now: number): Entry | undefined {
  const entry = entries.get(key);
  if (entry && entry.resetAt <= now) {
    entries.delete(key);
    return undefined;
  }
  return entry;
}

function makeRoom(now: number) {
  if (entries.size < MAX_ENTRIES) return;
  entries.forEach((entry, key) => {
    if (entry.resetAt <= now) entries.delete(key);
  });
  for (const key of Array.from(entries.keys())) {
    if (entries.size < MAX_ENTRIES) break;
    entries.delete(key);
  }
}

/** Zählt einen Versuch. Ist ein Limit erreicht, zählt er nicht, und die Wartezeit in Sekunden wird zurückgegeben. */
export function countAttempt(limits: Limit[], now = Date.now()): number | null {
  for (const { key, max } of limits) {
    const entry = activeEntry(key, now);
    if (entry && entry.count >= max) return Math.ceil((entry.resetAt - now) / 1000);
  }
  makeRoom(now);
  for (const { key } of limits) {
    const entry = entries.get(key);
    if (entry) entry.count += 1;
    else entries.set(key, { count: 1, resetAt: now + WINDOW_MS });
  }
  return null;
}

/** Nimmt einen gezählten Versuch zurück. */
export function uncountAttempt(key: string) {
  const entry = entries.get(key);
  if (entry) entry.count -= 1;
}

export function clearAttempts(keyPrefix: string) {
  entries.forEach((_, key) => {
    if (key.startsWith(keyPrefix)) entries.delete(key);
  });
}

export function waitText(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "eine Minute" : `${minutes} Minuten`;
}
