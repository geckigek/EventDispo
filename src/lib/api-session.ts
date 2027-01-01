import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import type { SessionData } from "@/lib/session";
import { sessionOptions } from "@/lib/session";

export async function getAppSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions);
}
