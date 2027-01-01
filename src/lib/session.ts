import { SessionOptions } from "iron-session";
import { SystemRole } from "@prisma/client";

export type SessionUser = {
  userId: string;
  role: SystemRole;
  /** Fehlt in Cookies aus Versionen vor 0.4.0 und entspricht dann 0. */
  sessionVersion?: number;
};

export type SessionData = {
  user?: SessionUser;
};

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET muss in Produktion gesetzt sein (mindestens 32 Zeichen).");
  }
  return "dev-only-secret-change-me-32chars!!";
}

export const sessionOptions: SessionOptions = {
  cookieName: "eventdispo_session",
  password: sessionSecret(),
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  },
};
