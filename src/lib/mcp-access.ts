import { createHash, randomBytes } from "crypto";
import type { User } from "@prisma/client";
import { appBaseUrl } from "@/lib/app-url";
import { isAdminOrPlanner } from "@/lib/event-access";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/session";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
export const ACCESS_TOKEN_SECONDS = 60 * 60;
const REFRESH_MS = 90 * DAY;
const CODE_MS = 5 * MINUTE;

export const KEY_DAYS = [30, 90, 365] as const;

export function mcpUrl(): string {
  return `${appBaseUrl()}/mcp`;
}

export type McpSettings = { enabled: boolean; canApply: boolean; canSend: boolean };

/** Was KI-Programme dürfen; legt ein Administrator fest. */
export async function loadMcpSettings(): Promise<McpSettings> {
  const row = await prisma.appSettings.findUnique({
    where: { id: "default" },
    select: { mcpEnabled: true, mcpCanApply: true, mcpCanSend: true },
  });
  return { enabled: !!row?.mcpEnabled, canApply: !!row?.mcpCanApply, canSend: !!row?.mcpCanSend };
}

export async function isMcpEnabled(): Promise<boolean> {
  return (await loadMcpSettings()).enabled;
}

/** Gespeichert wird nur der Hash, damit eine Datensicherung keine verwendbaren Zugänge enthält. */
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
const newSecret = (prefix: string) => `${prefix}_${randomBytes(32).toString("base64url")}`;
const inFuture = (ms: number) => new Date(Date.now() + ms);

/** Entfernt Zugänge, die auch nicht mehr verlängert werden können. */
async function removeExpired() {
  const now = new Date();
  await prisma.mcpAccess.deleteMany({
    where: { expiresAt: { lt: now }, OR: [{ refreshExpiresAt: null }, { refreshExpiresAt: { lt: now } }] },
  });
  await prisma.mcpAuthCode.deleteMany({ where: { expiresAt: { lt: now } } });
}

/** Erzeugt einen festen Schlüssel. Er wird nur dieses eine Mal im Klartext zurückgegeben. */
export async function createAccessKey(
  user: Pick<User, "id" | "sessionVersion">,
  name: string,
  days: number,
): Promise<string> {
  await removeExpired();
  const key = newSecret("evd");
  await prisma.mcpAccess.create({
    data: {
      userId: user.id,
      sessionVersion: user.sessionVersion,
      name,
      tokenHash: hash(key),
      expiresAt: inFuture(days * DAY),
    },
  });
  return key;
}

export type McpCaller = { user: SessionUser; accessId: string; accessName: string };

/** Zugang zum mitgeschickten Token oder null. Rolle und Passwortstand werden bei jeder Anfrage geprüft. */
export async function findCaller(req: Request): Promise<McpCaller | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer +(\S+)$/i)?.[1];
  if (!token) return null;
  const access = await prisma.mcpAccess.findUnique({
    where: { tokenHash: hash(token) },
    include: { user: { select: { id: true, role: true, sessionVersion: true } } },
  });
  if (!access || access.expiresAt <= new Date() || access.sessionVersion !== access.user.sessionVersion) return null;
  const user: SessionUser = { userId: access.user.id, role: access.user.role };
  if (!isAdminOrPlanner(user)) return null;

  if (!access.lastUsedAt || Date.now() - access.lastUsedAt.getTime() > MINUTE) {
    await prisma.mcpAccess.updateMany({ where: { id: access.id }, data: { lastUsedAt: new Date() } });
  }
  return { user, accessId: access.id, accessName: access.name };
}

// ---- OAuth: Anmeldung über den Browser, zum Beispiel für ChatGPT ----

/** Erlaubt sind HTTPS-Adressen und Programme auf dem eigenen Rechner. */
export function isAllowedRedirect(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash || u.username || u.password) return false;
    return u.protocol === "https:" || (u.protocol === "http:" && isLoopback(u));
  } catch {
    return false;
  }
}

function isLoopback(u: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
}

/** Genauer Vergleich. Nur bei Programmen auf dem eigenen Rechner darf der Port abweichen, weil er wechselt. */
function matchesRedirect(registered: string, requested: string): boolean {
  if (registered === requested) return true;
  const [a, b] = [new URL(registered), new URL(requested)];
  if (!isLoopback(a) || !isLoopback(b)) return false;
  a.port = b.port = "";
  return a.href === b.href;
}

export async function registerClient(name: string, redirectUris: string[]) {
  // Registrieren darf sich jedes Programm. Wurde es nie verwendet, wird es wieder entfernt.
  await prisma.mcpClient.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - DAY) }, accesses: { none: {} } },
  });
  return prisma.mcpClient.create({ data: { name, redirectUris } });
}

export type AuthorizeParams = Partial<Record<string, string>>;
export type AuthorizeRequest = {
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  state?: string;
};

/** Prüft die Anfrage eines Programms. Bei Fehlern wird nie weitergeleitet, sondern die Meldung angezeigt. */
export async function checkAuthorize(p: AuthorizeParams): Promise<AuthorizeRequest | { error: string }> {
  const client = p.client_id ? await prisma.mcpClient.findUnique({ where: { id: p.client_id } }) : null;
  if (!client) return { error: "Das Programm ist nicht bekannt. Entferne die Verbindung dort und richte sie neu ein." };
  const redirectUri = p.redirect_uri ?? "";
  if (!isAllowedRedirect(redirectUri) || !client.redirectUris.some((r) => matchesRedirect(r, redirectUri))) {
    return { error: "Die Rücksprungadresse gehört nicht zu diesem Programm." };
  }
  if (p.response_type !== "code" || p.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(p.code_challenge ?? "")) {
    return { error: "Das Programm unterstützt das nötige Anmeldeverfahren nicht." };
  }
  if (!isOwnResource(p.resource)) return { error: "Die Anfrage gilt für einen anderen Server." };
  return {
    clientId: client.id,
    clientName: client.name,
    redirectUri,
    codeChallenge: p.code_challenge!,
    state: p.state,
  };
}

export function isOwnResource(resource: string | undefined): boolean {
  if (!resource) return true;
  const plain = resource.replace(/\/$/, "").toLowerCase();
  return plain === mcpUrl().toLowerCase() || plain === appBaseUrl().toLowerCase();
}

/** Adresse zurück zum Programm, mit Code oder mit Ablehnung. */
export async function answerAuthorize(
  request: AuthorizeRequest,
  user: Pick<User, "id" | "sessionVersion"> | null,
): Promise<string> {
  const url = new URL(request.redirectUri);
  if (user) {
    const code = newSecret("evc");
    await prisma.mcpAuthCode.create({
      data: {
        codeHash: hash(code),
        clientId: request.clientId,
        userId: user.id,
        sessionVersion: user.sessionVersion,
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge,
        expiresAt: inFuture(CODE_MS),
      },
    });
    url.searchParams.set("code", code);
  } else {
    url.searchParams.set("error", "access_denied");
  }
  if (request.state) url.searchParams.set("state", request.state);
  url.searchParams.set("iss", appBaseUrl());
  return url.href;
}

function newTokens() {
  const accessToken = newSecret("evd");
  const refreshToken = newSecret("evr");
  return {
    plain: { accessToken, refreshToken },
    data: {
      tokenHash: hash(accessToken),
      expiresAt: inFuture(ACCESS_TOKEN_SECONDS * 1000),
      refreshHash: hash(refreshToken),
      refreshExpiresAt: inFuture(REFRESH_MS),
    },
  };
}

/** Löst einen Code ein. Er gilt nur einmal und nur für das Programm, das die Anfrage gestellt hat. */
export async function redeemCode(p: { code: string; clientId: string; redirectUri: string; verifier: string }) {
  await removeExpired();
  const codeHash = hash(p.code);
  const row = await prisma.mcpAuthCode.findUnique({ where: { codeHash }, include: { client: true } });
  if (!row) return null;
  // Erst löschen: Bei gleichzeitigen Anfragen gewinnt nur eine.
  const { count } = await prisma.mcpAuthCode.deleteMany({ where: { codeHash } });
  const challenge = createHash("sha256").update(p.verifier).digest("base64url");
  if (
    count === 0 ||
    row.expiresAt <= new Date() ||
    row.clientId !== p.clientId ||
    row.redirectUri !== p.redirectUri ||
    row.codeChallenge !== challenge
  ) {
    return null;
  }
  const tokens = newTokens();
  await prisma.mcpAccess.create({
    data: {
      userId: row.userId,
      sessionVersion: row.sessionVersion,
      clientId: row.clientId,
      name: row.client.name,
      ...tokens.data,
    },
  });
  return tokens.plain;
}

/** Verlängert einen Zugang; das bisherige Token-Paar wird ungültig. */
export async function refreshAccess(refreshToken: string, clientId: string) {
  const row = await prisma.mcpAccess.findUnique({
    where: { refreshHash: hash(refreshToken) },
    include: { user: { select: { sessionVersion: true } } },
  });
  if (!row || row.clientId !== clientId || row.sessionVersion !== row.user.sessionVersion) return null;
  const tokens = newTokens();
  const { count } = await prisma.mcpAccess.updateMany({
    where: { id: row.id, refreshHash: row.refreshHash, refreshExpiresAt: { gt: new Date() } },
    data: tokens.data,
  });
  return count === 0 ? null : tokens.plain;
}

// ---- Übersicht ----

export type AccessRow = {
  id: string;
  name: string;
  owner: string;
  isKey: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  validUntil: string;
};

/** Gültige Zugänge einer Person oder, ohne Angabe, aller Konten. */
export async function listAccesses(userId?: string): Promise<AccessRow[]> {
  const rows = await prisma.mcpAccess.findMany({
    where: { userId },
    include: { user: { select: { name: true, sessionVersion: true } } },
    orderBy: { createdAt: "desc" },
  });
  const now = new Date();
  return rows
    .map((r) => ({ ...r, until: r.refreshExpiresAt ?? r.expiresAt }))
    .filter((r) => r.until > now && r.sessionVersion === r.user.sessionVersion)
    .map((r) => ({
      id: r.id,
      name: r.name,
      owner: r.user.name,
      isKey: !r.clientId,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      validUntil: r.until.toISOString(),
    }));
}

const LOG_DAYS = 90;

export async function logCall(caller: McpCaller, action: string) {
  await prisma.mcpCall.create({
    data: { userId: caller.user.userId, accessName: caller.accessName, action: action.slice(0, 300) },
  });
  await prisma.mcpCall.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - LOG_DAYS * DAY) } } });
}
