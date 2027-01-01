import { isPrivateAddress, networkKey } from "@/lib/ip";

/**
 * Begrenzt fehlgeschlagene Anmeldungen. Gezählt wird pro Konto und Adresse, damit niemand
 * fremde Konten von außen sperren kann, und zusätzlich pro Adresse über alle Konten.
 * Der Stand liegt im Arbeitsspeicher, weil die Anwendung in einem einzigen Prozess läuft.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 10;
const MAX_PER_ADDRESS = 50;
const MAX_ENTRIES = 10_000;

type Entry = { count: number; resetAt: number };

// Über globalThis, weil Next.js Module pro Route getrennt laden kann.
const store = globalThis as unknown as { loginAttempts?: Map<string, Entry> };
const attempts = (store.loginAttempts ??= new Map());

const accountKey = (email: string, ip: string) => `konto|${email}|${networkKey(ip)}`;
const addressKey = (ip: string) => `adresse|${networkKey(ip)}`;

function limitsFor(email: string, ip: string): [string, number][] {
  const limits: [string, number][] = [[accountKey(email, ip), MAX_PER_ACCOUNT]];
  // Eine interne Adresse ist meist der Proxy selbst und stünde dann für alle Besucher.
  if (!isPrivateAddress(ip)) limits.push([addressKey(ip), MAX_PER_ADDRESS]);
  return limits;
}

function activeEntry(key: string, now: number): Entry | undefined {
  const entry = attempts.get(key);
  if (entry && entry.resetAt <= now) {
    attempts.delete(key);
    return undefined;
  }
  return entry;
}

function makeRoom(now: number) {
  if (attempts.size < MAX_ENTRIES) return;
  attempts.forEach((entry, key) => {
    if (entry.resetAt <= now) attempts.delete(key);
  });
  for (const key of Array.from(attempts.keys())) {
    if (attempts.size < MAX_ENTRIES) break;
    attempts.delete(key);
  }
}

/**
 * Zählt den Versuch schon vor der Passwortprüfung, damit gleichzeitige Anfragen das Limit nicht umgehen.
 * Gibt die Wartezeit in Sekunden zurück, wenn das Limit erreicht ist, sonst null.
 */
export function startLoginAttempt(email: string, ip: string, now = Date.now()): number | null {
  const limits = limitsFor(email, ip);
  for (const [key, max] of limits) {
    const entry = activeEntry(key, now);
    if (entry && entry.count >= max) return Math.ceil((entry.resetAt - now) / 1000);
  }
  makeRoom(now);
  for (const [key] of limits) {
    const entry = attempts.get(key);
    if (entry) entry.count += 1;
    else attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  }
  return null;
}

/** Erfolgreiche Anmeldungen zählen nicht als Versuch. */
export function loginSucceeded(email: string, ip: string) {
  attempts.delete(accountKey(email, ip));
  const entry = attempts.get(addressKey(ip));
  if (entry) entry.count -= 1;
}

/** Hebt die Sperre eines Kontos für alle Adressen auf, z. B. nach dem Zurücksetzen des Passworts. */
export function clearLoginAttempts(email: string) {
  attempts.forEach((_, key) => {
    if (key.startsWith(`konto|${email}|`)) attempts.delete(key);
  });
}
