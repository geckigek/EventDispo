import { isIPv6 } from "net";

export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, "");
  return /^(0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^::1?$|^f[cd]|^fe[89ab]/i.test(v4);
}

/**
 * Adresse des Aufrufers. Der letzte Eintrag stammt vom eigenen Reverse Proxy,
 * alle davor könnte der Aufrufer selbst mitgeschickt haben.
 */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unbekannt";
}

/** IPv6-Anschlüsse verfügen über ein ganzes /64-Netz, deshalb zählt nur dieses. */
export function networkKey(ip: string): string {
  const plain = ip.replace(/^::ffff:(?=\d+\.)/i, "");
  if (!isIPv6(plain)) return plain;
  const [head, tail] = plain.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}
