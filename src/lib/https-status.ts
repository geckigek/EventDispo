import { lookup } from "dns/promises";
import http from "http";
import { isIP } from "net";
import tls from "tls";

/** Prüft Domain und HTTPS der in APP_URL hinterlegten Adresse. Es werden nur Werte aus der .env geprüft, keine Nutzereingaben. */

export type CheckState = "ok" | "warn" | "error";
export type HttpsCheck = { label: string; state: CheckState; detail: string; hint?: string };
export type HttpsStatus = {
  /** off = noch nicht eingerichtet */
  state: CheckState | "off";
  title: string;
  appUrl: string;
  /** null bei localhost und internen Adressen */
  domain: string | null;
  checks: HttpsCheck[];
};

type Probe =
  | { ok: true; trusted: boolean; reason: string; issuer: string; validTo: Date }
  | { ok: false; code: string };

const TIMEOUT_MS = 5000;
/** Caddy erneuert Wochen vor Ablauf; so kurz davor ist die Erneuerung offenbar gescheitert. */
const EXPIRY_WARN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function isPrivateAddress(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, "");
  return /^(0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^::1?$|^f[cd]|^fe[89ab]/i.test(v4);
}

function probeTls(host: string, port: number, servername: string): Promise<Probe> {
  return new Promise((resolve) => {
    const socket = tls.connect({
      host,
      port,
      servername: isIP(servername) ? undefined : servername,
      // Auch ein ungültiges Zertifikat soll angezeigt werden; es werden keine Daten übertragen.
      rejectUnauthorized: false,
    });
    const finish = (p: Probe) => {
      socket.destroy();
      resolve(p);
    };
    socket.setTimeout(TIMEOUT_MS, () => finish({ ok: false, code: "ETIMEDOUT" }));
    socket.on("error", (e: NodeJS.ErrnoException) => finish({ ok: false, code: e.code ?? e.message }));
    socket.on("secureConnect", () => {
      const cert = socket.getPeerCertificate();
      const issuer = [cert.issuer?.O ?? cert.issuer?.CN].flat()[0];
      finish({
        ok: true,
        trusted: socket.authorized,
        reason: String(socket.authorizationError ?? ""),
        issuer: issuer ?? "unbekannt",
        validTo: new Date(cert.valid_to),
      });
    });
  });
}

function probeHttp(host: string): Promise<{ status: number; location: string } | null> {
  return new Promise((resolve) => {
    const req = http.get({ host, port: 80, path: "/", timeout: TIMEOUT_MS, agent: false }, (res) => {
      res.destroy();
      resolve({ status: res.statusCode ?? 0, location: res.headers.location ?? "" });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", () => resolve(null));
  });
}

async function checkDns(host: string): Promise<HttpsCheck> {
  const label = "DNS-Eintrag";
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  try {
    const addresses = (await Promise.race([lookup(host, { all: true }), timeout])).map((a) => a.address);
    const list = addresses.join(", ");
    if (addresses.every(isPrivateAddress)) {
      return {
        label,
        state: "warn",
        detail: `Die Domain zeigt auf eine interne Adresse (${list}).`,
        hint: "Let's Encrypt erreicht nur öffentliche Adressen. Trag beim Domain-Anbieter die öffentliche IP-Adresse des Servers ein.",
      };
    }
    return { label, state: "ok", detail: `Die Domain zeigt auf ${list}.` };
  } catch {
    return {
      label,
      state: "error",
      detail: "Für die Domain wurde keine Adresse gefunden.",
      hint: "Leg beim Domain-Anbieter einen A-Eintrag an, der auf die öffentliche IP-Adresse des Servers zeigt. Bis er überall gilt, kann es einige Stunden dauern.",
    };
  }
}

function certificateCheck(p: Extract<Probe, { ok: true }>): HttpsCheck {
  const label = "Zertifikat";
  const date = p.validTo.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  const days = Math.floor((p.validTo.getTime() - Date.now()) / DAY_MS);
  const logHint = "Die Ursache steht meist im Protokoll: docker compose -f docker-compose.prod.yml logs caddy";

  if (days < 0) {
    return { label, state: "error", detail: `Das Zertifikat ist am ${date} abgelaufen.`, hint: logHint };
  }
  if (!p.trusted) {
    const wrongName = p.reason.includes("ALTNAME");
    return {
      label,
      state: "error",
      detail: wrongName
        ? "Das Zertifikat wurde für eine andere Domain ausgestellt."
        : `Browser stufen das Zertifikat als nicht vertrauenswürdig ein (Aussteller: ${p.issuer}).`,
      hint: wrongName ? "Prüfe, ob DOMAIN und APP_URL in der .env dieselbe Domain enthalten." : logHint,
    };
  }
  const detail = `Ausgestellt von ${p.issuer}, gültig bis ${date} (noch ${days} ${days === 1 ? "Tag" : "Tage"}).`;
  if (days <= EXPIRY_WARN_DAYS) {
    return { label, state: "warn", detail, hint: `Die automatische Erneuerung hat offenbar nicht funktioniert. ${logHint}` };
  }
  return { label, state: "ok", detail };
}

async function checkCertificate(host: string, port: number): Promise<HttpsCheck[]> {
  const direct = await probeTls(host, port, host);
  if (direct.ok) return [certificateCheck(direct)];

  // Manche Router leiten Anfragen an die eigene öffentliche Adresse nicht zurück. Dann den Caddy-Dienst direkt fragen.
  const viaCaddy = await probeTls("caddy", 443, host);
  if (viaCaddy.ok) {
    return [
      certificateCheck(viaCaddy),
      {
        label: "Erreichbarkeit",
        state: "warn",
        detail: `Der Server erreicht sich selbst nicht über ${host}.`,
        hint: "Das liegt oft nur am Router. Öffne die Adresse zur Kontrolle mit dem Handy über das Mobilfunknetz.",
      },
    ];
  }

  // Caddy antwortet, hat aber noch kein Zertifikat für die Domain
  const noCertificate = [direct.code, viaCaddy.code].some((c) => /SSL|TLS|EPROTO|ECONNRESET/i.test(c));
  return [
    noCertificate
      ? {
          label: "Zertifikat",
          state: "error",
          detail: "Der Server antwortet, hat aber noch kein Zertifikat für diese Domain.",
          hint: "Direkt nach dem Start dauert es etwa eine Minute. Danach hilft das Protokoll: docker compose -f docker-compose.prod.yml logs caddy",
        }
      : {
          label: "Zertifikat",
          state: "error",
          detail: `Unter ${host} antwortet kein HTTPS-Dienst auf Port ${port}.`,
          hint: "Prüfe, ob COMPOSE_PROFILES=https in der .env steht und ob Firewall und Router die Ports 80 und 443 zum Server durchlassen.",
        },
  ];
}

async function checkRedirect(host: string): Promise<HttpsCheck> {
  const label = "Weiterleitung von HTTP";
  const r = await probeHttp(host);
  if (!r) {
    return {
      label,
      state: "warn",
      detail: "Port 80 antwortet nicht.",
      hint: "Wer die Adresse ohne https:// eingibt, landet im Leeren. Gib Port 80 in Firewall und Router frei.",
    };
  }
  if (r.status >= 300 && r.status < 400 && r.location.startsWith("https://")) {
    return { label, state: "ok", detail: "Aufrufe über http:// werden auf https:// umgeleitet." };
  }
  return {
    label,
    state: "warn",
    detail: "Aufrufe über http:// werden nicht auf https:// umgeleitet.",
    hint: "Auf Port 80 antwortet vermutlich ein anderer Webserver. Richte dort eine Weiterleitung auf https:// ein.",
  };
}

const TITLES: Record<CheckState, string> = {
  ok: "HTTPS ist aktiv",
  warn: "HTTPS ist aktiv, es gibt aber Hinweise",
  error: "HTTPS funktioniert nicht",
};

export async function getHttpsStatus(appUrl: string): Promise<HttpsStatus> {
  let url: URL;
  try {
    url = new URL(appUrl);
  } catch {
    return { state: "error", title: "APP_URL in der .env ist keine gültige Adresse", appUrl, domain: null, checks: [] };
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const internal = host === "localhost" || (isIP(host) > 0 && isPrivateAddress(host));
  const domain = internal ? null : host;
  if (url.protocol !== "https:") {
    return { state: "off", title: "HTTPS ist nicht eingerichtet", appUrl, domain, checks: [] };
  }

  const port = Number(url.port) || 443;
  const [dns, certificate, redirect] = await Promise.all([
    isIP(host) || internal ? null : checkDns(host),
    checkCertificate(host, port),
    port === 443 ? checkRedirect(host) : null,
  ]);
  const checks = [dns, ...certificate, redirect].filter((c): c is HttpsCheck => c !== null);
  const state = checks.some((c) => c.state === "error") ? "error" : checks.some((c) => c.state === "warn") ? "warn" : "ok";
  return { state, title: TITLES[state], appUrl, domain, checks };
}
