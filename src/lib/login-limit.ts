import { isPrivateAddress, networkKey } from "@/lib/ip";
import { clearAttempts, countAttempt, uncountAttempt, type Limit } from "@/lib/rate-limit";

/**
 * Begrenzt fehlgeschlagene Anmeldungen. Gezählt wird pro Konto und Adresse, damit niemand
 * fremde Konten von außen sperren kann, und zusätzlich pro Adresse über alle Konten.
 */
const MAX_PER_ACCOUNT = 10;
const MAX_PER_ADDRESS = 50;

const accountPrefix = (email: string) => `konto|${email}|`;
const accountKey = (email: string, ip: string) => `${accountPrefix(email)}${networkKey(ip)}`;
const addressKey = (ip: string) => `adresse|${networkKey(ip)}`;

/**
 * Zählt den Versuch schon vor der Passwortprüfung, damit gleichzeitige Anfragen das Limit nicht umgehen.
 * Gibt die Wartezeit in Sekunden zurück, wenn das Limit erreicht ist, sonst null.
 */
export function startLoginAttempt(email: string, ip: string, now = Date.now()): number | null {
  const limits: Limit[] = [{ key: accountKey(email, ip), max: MAX_PER_ACCOUNT }];
  // Eine interne Adresse ist meist der Proxy selbst und stünde dann für alle Besucher.
  if (!isPrivateAddress(ip)) limits.push({ key: addressKey(ip), max: MAX_PER_ADDRESS });
  return countAttempt(limits, now);
}

/** Erfolgreiche Anmeldungen zählen nicht als Versuch. */
export function loginSucceeded(email: string, ip: string) {
  clearAttempts(accountKey(email, ip));
  uncountAttempt(addressKey(ip));
}

/** Hebt die Sperre eines Kontos für alle Adressen auf, z. B. nach dem Zurücksetzen des Passworts. */
export function clearLoginAttempts(email: string) {
  clearAttempts(accountPrefix(email));
}
